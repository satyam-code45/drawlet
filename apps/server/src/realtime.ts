import type { IncomingMessage, Server } from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import { prismaClient } from "@repo/db/client";
import { verifyLogin } from "./lib/auth";
import { roomTokenOk } from "./lib/rooms";
import { startBus, publish, markPresent, markAbsent, presentIn, busEnabled } from "./bus";
import { runAI } from "./ai-relay";

const metrics = { connections: 0, messages: 0, startedAt: Date.now() };

export function stats() {
  return {
    openSockets: users.filter((u) => u.ws.readyState === WebSocket.OPEN).length,
    connectionsTotal: metrics.connections,
    rooms: new Set(users.flatMap((u) => u.rooms)).size,
    boardMessages: metrics.messages,
    uptimeSeconds: Math.round((Date.now() - metrics.startedAt) / 1000),
    busEnabled: busEnabled(),
  };
}

interface User {
  ws: WebSocket;
  rooms: string[];
  userId: string;
  name: string;
}

const users: User[] = [];

// published to the bus so other instances deliver it, then sent to local sockets
function toRoom(roomId: string, payload: string) {
  publish(roomId, payload);
  deliverLocally(roomId, payload);
}

function deliverLocally(roomId: string, payload: string) {
  users.forEach((u) => {
    if (!u.rooms.includes(roomId) || u.ws.readyState !== WebSocket.OPEN) return;
    // a slow reader must not grow an unbounded send buffer
    if (u.ws.bufferedAmount > 1_000_000) return;
    u.ws.send(payload);
  });
}

startBus(deliverLocally);

// setTimeout's ceiling, larger delays wrap and fire immediately
const MAX_TIMEOUT = 2_147_483_647;
const CLOSE_INVALID = 4001;
const CLOSE_EXPIRED = 4002;

function roomKey(raw: unknown): string | null {
  const s = String(raw ?? "");
  return /^[1-9]\d{0,8}$/.test(s) ? s : null;
}

// owner, anyone if the room has no password, or a holder of a valid room pass
async function mayJoin(roomId: number, userId: string, roomToken: unknown): Promise<boolean> {
  const room = await prismaClient.room.findUnique({ where: { id: roomId }, select: { adminId: true, password: true } });
  if (!room) return false;
  return !room.password || room.adminId === userId || roomTokenOk(roomToken, roomId, userId);
}

async function broadcastPresence(roomId: string) {
  // reconnects can leave a stale entry, so dedupe by userId
  const roomUsers = users.filter((u) => u.rooms.includes(roomId) && u.ws.readyState === WebSocket.OPEN);
  const local = Array.from(new Map(roomUsers.map((u) => [u.userId, u])).values())
    .map((u) => ({ userId: u.userId, name: u.name }));

  const everyone = busEnabled()
    ? Array.from(new Map((await presentIn(roomId)).map((u) => [u.userId, u])).values())
    : local;

  toRoom(roomId, JSON.stringify({ type: "presence", roomId, users: everyone }));
}

// auth runs in the handshake so a bad token gets a 401, not a socket that dies
export function attachRealtime(server: Server) {
  const authOf = new WeakMap<IncomingMessage, { userId: string; expiresAt: number }>();
  const wss = new WebSocketServer({
    server,
    verifyClient: (info, done) => {
      const token = new URL(info.req.url ?? "/", "http://x").searchParams.get("token") ?? "";
      verifyLogin(token).then(
        (auth) => {
          if (!auth) return done(false, 401, "invalid token");
          authOf.set(info.req, auth);
          done(true);
        },
        () => done(false, 401, "invalid token"),
      );
    },
  });

wss.on("connection", function connection(ws, request) {
  const url = request.url;
  if (!url) { ws.close(); return; }

  // already checked in verifyClient
  let userId = "";
  const ready = Promise.resolve(authOf.get(request) ?? null).then((auth) => {
    if (!auth) { ws.close(CLOSE_INVALID, "invalid token"); return false; }
    userId = auth.userId;
    users.push({ userId, rooms: [], ws, name: "Anonymous" });
    metrics.connections++;
    armExpiry(auth.expiresAt);
    return true;
  }, () => { ws.close(CLOSE_INVALID, "invalid token"); return false; });

  // close the socket when the token expires, not just check it at connect
  let expiryTimer: NodeJS.Timeout | undefined;
  const armExpiry = (expiresAt: number) => {
    clearTimeout(expiryTimer);
    if (!expiresAt) return;
    const ms = expiresAt - Date.now();
    if (ms <= 0) { ws.close(CLOSE_EXPIRED, "token expired"); return; }
    // setTimeout clamps anything over ~24.8 days to 1ms, so re-arm in chunks
    expiryTimer = setTimeout(
      () => armExpiry(expiresAt),
      Math.min(ms, MAX_TIMEOUT),
    );
  };
  ws.on("close", () => clearTimeout(expiryTimer));

  ws.on("message", async function message(data) {
    if (!(await ready)) return;
    let parsedData: Record<string, unknown>;
    try {
      parsedData = JSON.parse(data as unknown as string);
    } catch {
      return; // malformed frame, ignore rather than crash the handler
    }

    // keep-alive ping, receiving it is the whole point
    if (parsedData.type === "ping") return;

    try {
      if (parsedData.type === "reauth") {
        const next = await verifyLogin(String(parsedData.token ?? ""));
        if (!next || next.userId !== userId) { ws.close(CLOSE_INVALID, "invalid token"); return; }
        armExpiry(next.expiresAt);
        return;
      }

      if (parsedData.type === "join_room") {
        const user = users.find((x) => x.ws === ws);
        if (!user) return;
        const roomId = roomKey(parsedData.roomId);
        if (!roomId || !(await mayJoin(Number(roomId), userId, parsedData.roomToken))) {
          ws.send(JSON.stringify({ type: "join_denied", roomId: parsedData.roomId }));
          return;
        }
        if (!user.rooms.includes(roomId)) user.rooms.push(roomId);
        if (typeof parsedData.name === "string") user.name = parsedData.name;
        await markPresent(roomId, user.userId, user.name);
        await broadcastPresence(roomId);
        return;
      }

      if (parsedData.type === "leave_room") {
        const user = users.find((x) => x.ws === ws);
        if (!user) return;
        const roomId = String(parsedData.roomId);
        if (!user.rooms.includes(roomId)) return;
        user.rooms = user.rooms.filter((r) => r !== roomId);
        await markAbsent(roomId, user.userId);
        await broadcastPresence(roomId);
        return;
      }

      // ephemeral, never stored
      if (parsedData.type === "ai_activity") {
        const user = users.find((x) => x.ws === ws);
        const roomId = String(parsedData.roomId);
        if (!user || !user.rooms.includes(roomId)) return;
        const payload = JSON.stringify({
          type: "ai_activity",
          roomId: parsedData.roomId,
          name: user.name,
          state: parsedData.state,
        });
        toRoom(roomId, payload);
        return;
      }

      if (parsedData.type === "chat_message") {
        const user = users.find((x) => x.ws === ws);
        // only into rooms this socket joined, which is where access is checked
        if (!user || !user.rooms.includes(String(parsedData.roomId))) return;
        const roomId = Number(parsedData.roomId);
        const text = String(parsedData.text ?? "").slice(0, 2000).trim();
        if (!text) return;

        const row = await prismaClient.chat.create({
          data: { roomId, userId, message: text, kind: "user" },
          select: { id: true, createdAt: true },
        });

        toRoom(String(roomId), JSON.stringify({
          type: "chat_message",
          roomId,
          id: row.id,
          userId,
          name: user.name,
          kind: "user",
          text,
          createdAt: row.createdAt,
        }));

        if (/(^|\s)@ai\b/i.test(text)) {
          // fire and forget, the reply streams on its own
          void runAI({
            roomId,
            userId,
            name: user.name,
            question: text.replace(/(^|\s)@ai\b/i, " ").trim(),
            board: String(parsedData.board ?? "(not provided)"),
            emit: (payload) => toRoom(String(roomId), payload),
          });
        }
        return;
      }

      if (parsedData.type === "board") {
        const user = users.find((x) => x.ws === ws);
        if (!user || !user.rooms.includes(String(parsedData.roomId)) || typeof parsedData.message !== "string") return;
        metrics.messages++;
        const roomId = Number(parsedData.roomId);
        let message = parsedData.message;
        let body: Record<string, unknown>;
        try { body = JSON.parse(message); } catch { return; }
        if (!body || typeof body !== "object") return;
        // only a top-level snapshot: true counts; upTo is capped so a forged one hides nothing
        const isSnapshot = body.snapshot === true;
        if (isSnapshot) {
          const last = await prismaClient.boardEvent.findFirst({
            where: { roomId, kind: { not: "snapshot" } }, orderBy: { id: "desc" }, select: { id: true },
          });
          body.upTo = Math.max(0, Math.min(Number(body.upTo) || 0, last?.id ?? 0));
          message = JSON.stringify(body);
        }

        // the first query after idle can fail while the db wakes up, so retry once
        let persisted = false;
        let lastErr: unknown;
        for (let attempt = 0; attempt < 2 && !persisted; attempt++) {
          try {
            const kind = isSnapshot ? "snapshot" : "erase" in body ? "shape_erase" : "shape_upsert";
            await prismaClient.boardEvent.create({ data: { roomId, userId, kind, payload: message } });
            persisted = true;
          } catch (err) {
            lastErr = err;
            if (attempt === 0) await new Promise((r) => setTimeout(r, 500));
          }
        }

        if (!persisted) {
          console.error(`[ws] failed to persist board event for room ${roomId} after retry:`, lastErr);
          // never broadcast what didn't save, a reload would diverge from what others saw
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "board_failed", roomId }));
          }
          return;
        }

        // snapshots are a storage detail, nobody needs them pushed
        if (isSnapshot) return;

        toRoom(String(roomId), JSON.stringify({ type: "board", message, roomId }));
      }
    } catch (err) {
      console.error("[ws] message handler error:", err);
    }
  });

  ws.on("close", async () => {
    const user = users.find((u) => u.ws === ws);
    if (!user) return;
    const rooms = [...user.rooms];
    users.splice(users.indexOf(user), 1);
    for (const roomId of rooms) {
      await markAbsent(roomId, user.userId);
      await broadcastPresence(roomId);
    }
  });
});
}

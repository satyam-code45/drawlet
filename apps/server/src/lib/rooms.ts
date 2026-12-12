import { timingSafeEqual } from "node:crypto";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { seal, open } from "@repo/ai";
import { prismaClient } from "@repo/db/client";
import { getUserId, JWT_SECRET, type HasHeaders } from "./auth";

export function signRoomToken(roomId: number, userId: string): string {
  return jwt.sign({ purpose: "room", roomId, userId }, JWT_SECRET, { expiresIn: "30d" });
}

export function roomTokenOk(token: unknown, roomId: number, userId: string): boolean {
  try {
    const d = jwt.verify(String(token ?? ""), JWT_SECRET) as jwt.JwtPayload;
    return d.purpose === "room" && d.roomId === roomId && d.userId === userId;
  } catch {
    return false;
  }
}

export function parseRoomId(raw: unknown): number | null {
  const s = String(raw ?? "");
  return /^[1-9]\d{0,8}$/.test(s) ? Number(s) : null;
}

export const hashRoomPassword = (pw: string) => bcrypt.hash(pw, 10);

// Old rooms stored the password in plain text, so both forms are accepted.
export async function roomPasswordOk(stored: string, given: string): Promise<boolean> {
  if (stored.startsWith("$2")) return bcrypt.compare(given, stored);
  const a = Buffer.from(stored), b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

type Room = NonNullable<Awaited<ReturnType<typeof prismaClient.room.findUnique>>>;

export type Denied = { status: number; body: { message: string; needsPassword?: boolean } };

// Allowed: the owner, anyone signed in for an open room, or a holder of a room pass.
export async function roomAccess(req: HasHeaders, rawRoomId: unknown): Promise<{ userId: string; room: Room } | Denied> {
  const userId = await getUserId(req);
  if (!userId) return { status: 401, body: { message: "Unauthorized" } };
  const id = parseRoomId(rawRoomId);
  if (!id) return { status: 400, body: { message: "Invalid room ID" } };
  const room = await prismaClient.room.findUnique({ where: { id } });
  if (!room) return { status: 404, body: { message: "Room not found." } };
  if (room.password && room.adminId !== userId && !roomTokenOk(req.get("x-room-token"), id, userId)) {
    return { status: 403, body: { message: "This room is password protected.", needsPassword: true } };
  }
  return { userId, room };
}

// Encrypted copy so the owner can see their room password again.
export function sealRoomPassword(plain: string): string | null {
  try {
    const s = seal(plain);
    return [s.iv, s.authTag, s.ciphertext].map((b) => b.toString("base64")).join(".");
  } catch {
    return null;
  }
}

export function openRoomPassword(sealed: string | null): string | null {
  if (!sealed) return null;
  try {
    const [iv, authTag, ciphertext] = sealed.split(".").map((p) => Buffer.from(p, "base64"));
    return open({ iv: iv!, authTag: authTag!, ciphertext: ciphertext!, keyVersion: 1 });
  } catch {
    return null;
  }
}

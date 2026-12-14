import { createHash } from "node:crypto";
import jwt from "jsonwebtoken";
import { prismaClient } from "@repo/db/client";

if (process.env.NODE_ENV === "production" && !process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET must be set in production");
}
export const JWT_SECRET = process.env.JWT_SECRET ?? "dev-secret";

// tokens carry a password fingerprint so a password change signs everyone out
const fingerprint = (passwordHash: string) =>
  createHash("sha256").update(passwordHash).digest("base64url").slice(0, 16);

export function signToken(userId: string, passwordHash: string): string {
  return jwt.sign({ userId, pw: fingerprint(passwordHash) }, JWT_SECRET, { expiresIn: "30d" });
}

export function readLoginToken(token: string): { userId: string; pw: string; exp: number } | null {
  try {
    const d = jwt.verify(token, JWT_SECRET) as jwt.JwtPayload;
    if (d.purpose || typeof d.userId !== "string" || typeof d.pw !== "string") return null;
    return { userId: d.userId, pw: d.pw, exp: d.exp ?? 0 };
  } catch {
    return null;
  }
}

export async function verifyLogin(token: string): Promise<{ userId: string; expiresAt: number } | null> {
  const claim = readLoginToken(token);
  if (!claim) return null;
  const user = await prismaClient.user.findUnique({ where: { id: claim.userId }, select: { password: true } });
  if (!user || fingerprint(user.password) !== claim.pw) return null;
  return { userId: claim.userId, expiresAt: claim.exp * 1000 };
}

export type HasHeaders = { get(name: string): string | undefined };

export async function getUserId(req: HasHeaders): Promise<string | null> {
  const token = req.get("authorization") ?? "";
  return readLoginToken(token) ? ((await verifyLogin(token))?.userId ?? null) : null;
}

export function bodyOf(req: { body?: unknown }): Record<string, unknown> {
  const body = req.body;
  return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
}

export function signResetToken(email: string, passwordHash: string): string {
  return jwt.sign({ email, purpose: "reset", pw: fingerprint(passwordHash) }, JWT_SECRET, { expiresIn: "1h" });
}

export function readResetToken(token: string): { email: string; fresh: (hash: string) => boolean } | null {
  try {
    const d = jwt.verify(token, JWT_SECRET) as jwt.JwtPayload;
    if (d.purpose !== "reset" || typeof d.email !== "string" || typeof d.pw !== "string") return null;
    return { email: d.email, fresh: (hash) => fingerprint(hash) === d.pw };
  } catch {
    return null;
  }
}

// a sign-up link proves the address is real; the account is created only when it's opened
export function signSignupToken(email: string, name: string): string {
  return jwt.sign({ email, name, purpose: "signup" }, JWT_SECRET, { expiresIn: "1h" });
}

export function readSignupToken(token: string): { email: string; name: string } | null {
  try {
    const d = jwt.verify(token, JWT_SECRET) as jwt.JwtPayload;
    if (d.purpose !== "signup" || typeof d.email !== "string" || typeof d.name !== "string") return null;
    return { email: d.email, name: d.name };
  } catch {
    return null;
  }
}

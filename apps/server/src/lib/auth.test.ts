import { test } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { getUserId, readResetToken, readSignupToken, signResetToken, signSignupToken, signToken, JWT_SECRET } from "./auth.ts";
import { EmailSchema, PasswordSchema } from "@repo/common/types";

// reset tokens are bound to the password hash, so a password change kills them
test("reset token works for its own password hash only", () => {
  const token = signResetToken("a@b.co", "$2b$10$hashBefore");
  const claim = readResetToken(token);
  assert.ok(claim);
  assert.equal(claim.email, "a@b.co");
  assert.equal(claim.fresh("$2b$10$hashBefore"), true);
  assert.equal(claim.fresh("$2b$10$hashAfter"), false);
});

test("a sign-in token or garbage is not a reset token", () => {
  assert.equal(readResetToken(signToken("user-1", "$2b$10$hash")), null);
  assert.equal(readResetToken("not-a-jwt"), null);
});

const withAuth = (token: string) => ({ get: (name: string) => (name === "authorization" ? token : undefined) });

// refused before any db lookup, so these run without one
test("a reset link or a room pass is never a login", async () => {
  assert.equal(await getUserId(withAuth(signResetToken("a@b.co", "$2b$10$hash"))), null);
  const roomPass = jwt.sign({ purpose: "room", roomId: 1, userId: "user-1" }, JWT_SECRET);
  assert.equal(await getUserId(withAuth(roomPass)), null);
});

test("a login token without a password fingerprint is refused", async () => {
  assert.equal(await getUserId(withAuth(jwt.sign({ userId: "user-1" }, JWT_SECRET))), null);
  assert.equal(await getUserId(withAuth("not-a-jwt")), null);
});

test("a sign-up link carries the email and name, and is nothing else", async () => {
  const token = signSignupToken("new@b.co", "Ada");
  assert.deepEqual(readSignupToken(token), { email: "new@b.co", name: "Ada" });
  assert.equal(readResetToken(token), null);
  assert.equal(await getUserId(withAuth(token)), null);
  assert.equal(readSignupToken(signResetToken("a@b.co", "$2b$10$hash")), null);
  assert.equal(readSignupToken(signToken("user-1", "$2b$10$hash")), null);
});

test("emails are trimmed and lowercased, bad ones refused", () => {
  assert.equal(EmailSchema.parse("  Ada@Example.COM "), "ada@example.com");
  for (const bad of ["", "ada", "ada@", "@x.co", "a b@x.co"]) assert.equal(EmailSchema.safeParse(bad).success, false, bad);
});

test("passwords need 8+ characters, not just spaces, mixed case, a number and a symbol, within bcrypt's 72 bytes", () => {
  const msg = (p: string) => PasswordSchema.safeParse(p).error?.issues[0]?.message;
  assert.equal(msg("Ab1!xyz"), "Use at least 8 characters.");
  assert.equal(msg("        "), "A password can't be only spaces.");
  assert.equal(msg("abcdef1!"), "Add an uppercase letter.");
  assert.equal(msg("ABCDEF1!"), "Add a lowercase letter.");
  assert.equal(msg("Abcdefg!"), "Add a number.");
  assert.equal(msg("Abcdef 1"), "Add a symbol, like ! or #.");
  assert.equal(msg("Abcdef1!"), undefined);
  assert.equal(msg("Aa1!" + "a".repeat(68)), undefined); // 72 bytes
  assert.equal(msg("Aa1!" + "a".repeat(69)), "Use at most 72 characters.");
  assert.equal(msg("Aa1!" + "é".repeat(35)), "Use at most 72 characters."); // 74 bytes
});

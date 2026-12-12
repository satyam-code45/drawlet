import { Router } from "express";
import bcrypt from "bcrypt";
import { prismaClient } from "@repo/db/client";
import { CreateUserSchema, SignInSchema } from "@repo/common/types";
import { getUserId, bodyOf, readResetToken, signResetToken, signToken } from "../lib/auth";
import { sendMail } from "../lib/mail";

export const auth: Router = Router();

const validPassword = (pw: unknown): pw is string => typeof pw === "string" && pw.length >= 8 && pw.length <= 72;

auth.post("/sign-up", async (req, res) => {
  const parsed = CreateUserSchema.safeParse(bodyOf(req));
  if (!parsed.success) return void res.status(400).json({ message: "Incorrect Inputs" });

  const existing = await prismaClient.user.findUnique({ where: { email: parsed.data.email } });
  if (existing) return void res.status(409).json({ message: "User already exists!" });

  const user = await prismaClient.user.create({
    data: { ...parsed.data, password: await bcrypt.hash(parsed.data.password, 10) },
  });
  return void res.json({ token: signToken(user.id, user.password), name: user.name, userId: user.id });
});

auth.post("/sign-in", async (req, res) => {
  const parsed = SignInSchema.safeParse(bodyOf(req));
  if (!parsed.success) return void res.status(400).json({ message: "Incorrect Inputs" });

  const user = await prismaClient.user.findUnique({ where: { email: parsed.data.email } });
  const valid = user ? await bcrypt.compare(parsed.data.password, user.password) : false;
  // Same message either way, so sign-in doesn't reveal which emails exist.
  if (!user || !valid) return void res.status(401).json({ message: "Incorrect email or password!" });

  return void res.json({ token: signToken(user.id, user.password), name: user.name, userId: user.id });
});

auth.post("/change-password", async (req, res) => {
  const userId = await getUserId(req);
  if (!userId) return void res.status(403).json({ message: "Unauthorized" });

  const { currentPassword, newPassword } = bodyOf(req);
  if (typeof currentPassword !== "string" || !currentPassword) {
    return void res.status(400).json({ message: "Current and new password are required" });
  }
  if (!validPassword(newPassword)) return void res.status(400).json({ message: "Use 8 to 72 characters." });

  const user = await prismaClient.user.findUnique({ where: { id: userId } });
  if (!user) return void res.status(404).json({ message: "User not found" });
  if (!(await bcrypt.compare(currentPassword, user.password))) {
    return void res.status(400).json({ message: "Current password is incorrect" });
  }

  const password = await bcrypt.hash(newPassword, 10);
  await prismaClient.user.update({ where: { id: userId }, data: { password } });
  return void res.json({ message: "Password changed successfully", token: signToken(userId, password) });
});

const RESET_SENT = { message: "If that email has an account, a reset link is on its way." };

// ponytail: no per-address rate limit; add one if this gets abused.
auth.post("/forgot-password", async (req, res) => {
  const { email } = bodyOf(req);
  if (typeof email !== "string" || !/^[^\s@<>]+@[^\s@<>]+$/.test(email.trim())) {
    return void res.status(400).json({ message: "Enter a valid email address." });
  }

  const dev = process.env.NODE_ENV !== "production";
  // Never build the link from the Host header: a caller could point it at their own site.
  const appUrl = process.env.APP_URL ?? (dev ? "http://localhost:3001" : undefined);
  if (!appUrl || (!process.env.SMTP_ADDR && !dev)) {
    return void res.status(503).json({ message: "Password reset by email is not set up on this server yet." });
  }

  const user = await prismaClient.user.findUnique({ where: { email: email.trim() } });
  if (!user) return void res.json(RESET_SENT);

  const token = encodeURIComponent(signResetToken(user.email, user.password));
  const link = `${appUrl.replace(/\/+$/, "")}/reset-password?token=${token}`;
  try {
    const sent = await sendMail(
      user.email,
      "Reset your Drawlet password",
      `Open this link to choose a new password:\n\n${link}\n\nIt works once, for an hour. If you did not ask for it, ignore this email.\n`,
    );
    if (!sent) console.warn(`[forgot-password] SMTP not configured, reset link: ${link}`);
  } catch (err) {
    console.error("[forgot-password] send failed", err);
    return void res.status(502).json({ message: "Could not send the email. Try again in a minute." });
  }
  return void res.json(RESET_SENT);
});

const RESET_EXPIRED = { message: "This reset link has expired or was already used. Ask for a new one." };

auth.post("/reset-password", async (req, res) => {
  const { token, newPassword } = bodyOf(req);
  if (typeof token !== "string" || !token) return void res.status(400).json({ message: "Token and new password are required" });
  if (!validPassword(newPassword)) return void res.status(400).json({ message: "Use 8 to 72 characters." });

  const claim = readResetToken(token);
  const user = claim && (await prismaClient.user.findUnique({ where: { email: claim.email } }));
  if (!claim || !user || !claim.fresh(user.password)) return void res.status(400).json(RESET_EXPIRED);

  // Matching on the old hash makes the link single-use even under concurrent requests.
  const { count } = await prismaClient.user.updateMany({
    where: { id: user.id, password: user.password },
    data: { password: await bcrypt.hash(newPassword, 10) },
  });
  if (count !== 1) return void res.status(400).json(RESET_EXPIRED);
  return void res.json({ message: "Password reset successfully" });
});

import nodemailer from "nodemailer";

// plain-text mail via SMTP_ADDR (host:port); returns false when no server is configured
export async function sendMail(to: string, subject: string, text: string): Promise<boolean> {
  const addr = process.env.SMTP_ADDR;
  if (!addr) return false;
  const [host, port] = addr.split(":");
  const user = process.env.SMTP_USERNAME;
  const transport = nodemailer.createTransport({
    host,
    port: Number(port || 587),
    secure: Number(port) === 465,
    requireTLS: Number(port) !== 465,
    auth: { user, pass: process.env.SMTP_PASSWORD },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  await transport.sendMail({ from: `Drawlet <${process.env.SMTP_FROM || user}>`, to, subject, text });
  return true;
}

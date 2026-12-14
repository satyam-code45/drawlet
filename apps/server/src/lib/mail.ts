import nodemailer from "nodemailer";

const sender = () => process.env.MAIL_FROM || process.env.SMTP_FROM || process.env.SMTP_USERNAME || "";

export const mailConfigured = () => !!(process.env.BREVO_API_KEY || process.env.SMTP_ADDR) && !!sender();

// brevo goes over https, which works on hosts that block smtp ports (render free)
async function sendWithBrevo(to: string, subject: string, text: string, html?: string) {
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": process.env.BREVO_API_KEY!, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ sender: { name: "Drawlet", email: sender() }, to: [{ email: to }], subject, textContent: text, ...(html && { htmlContent: html }) }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`brevo ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

async function sendWithSmtp(to: string, subject: string, text: string, html?: string) {
  const [host, port] = process.env.SMTP_ADDR!.split(":");
  const transport = nodemailer.createTransport({
    host,
    port: Number(port || 587),
    secure: Number(port) === 465,
    requireTLS: Number(port) !== 465,
    auth: { user: process.env.SMTP_USERNAME, pass: process.env.SMTP_PASSWORD },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  await transport.sendMail({ from: `Drawlet <${sender()}>`, to, subject, text, html });
}

// returns false when no mail service is configured
// html is optional; the plain text always goes too, for clients that block html
export async function sendMail(to: string, subject: string, text: string, html?: string): Promise<boolean> {
  if (!mailConfigured()) return false;
  if (process.env.BREVO_API_KEY) await sendWithBrevo(to, subject, text, html);
  else await sendWithSmtp(to, subject, text, html);
  return true;
}

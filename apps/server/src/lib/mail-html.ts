// Branded HTML body for account emails. Tables and inline styles because email
// clients ignore most CSS; the logo is a PNG because many clients block SVG.
const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function mailHtml(o: { base: string; heading: string; intro: string; button: string; link: string; note: string }): string {
  const link = esc(o.link);
  return `<!doctype html>
<html><body style="margin:0;background:#eef2f9">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2f9;padding:32px 12px;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #dde3ee;border-radius:14px">
<tr><td style="padding:28px 32px 0">
<img src="${esc(o.base)}/apple-touch-icon.png" width="36" height="36" alt="" style="vertical-align:middle;border-radius:9px">
<span style="vertical-align:middle;margin-left:10px;font-size:17px;font-weight:600;color:#141a26">Drawlet</span>
</td></tr>
<tr><td style="padding:24px 32px 0">
<h1 style="margin:0 0 10px;font-size:20px;line-height:1.3;color:#141a26">${esc(o.heading)}</h1>
<p style="margin:0;font-size:15px;line-height:1.55;color:#454d5c">${esc(o.intro)}</p>
</td></tr>
<tr><td style="padding:24px 32px">
<a href="${link}" style="display:inline-block;background:#2c5dbd;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 24px;border-radius:9px">${esc(o.button)}</a>
</td></tr>
<tr><td style="padding:0 32px 28px;font-size:13px;line-height:1.55;color:#717887">
<p style="margin:0 0 12px">${esc(o.note)}</p>
<p style="margin:0">Button not working? Paste this link into your browser:<br><a href="${link}" style="color:#717887;word-break:break-all">${link}</a></p>
</td></tr>
</table>
</td></tr>
</table>
</body></html>`;
}

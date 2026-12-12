import { redact } from "@repo/ai";

type Level = "info" | "warn" | "error";

// scrub here, not at call sites; credentials leak through logs more than the db
export function log(level: Level, event: string, fields: Record<string, unknown> = {}) {
  const line = JSON.stringify({ t: new Date().toISOString(), level, event, ...redact(fields) });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

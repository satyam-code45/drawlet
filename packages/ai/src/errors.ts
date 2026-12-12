export type AIErrorKind =
  | "rate_limit" | "overloaded" | "timeout" | "model_gone"
  | "auth" | "invalid_output" | "content_filter" | "unknown";

export class AIError extends Error {
  kind: AIErrorKind;

  constructor(kind: AIErrorKind, message: string) {
    super(message);
    this.name = "AIError";
    this.kind = kind;
  }
}

// instanceof is unreliable (package loaded twice, prisma rethrows), check the shape
export function isAIError(err: unknown): err is AIError {
  return Boolean(err) && (err as AIError).name === "AIError" && typeof (err as AIError).kind === "string";
}

const BY_STATUS: Record<number, AIErrorKind> = {
  401: "auth", 403: "auth", 408: "timeout", 429: "rate_limit",
  500: "overloaded", 502: "overloaded", 503: "overloaded", 504: "overloaded",
};

// retries key off our own error types, not vendor status codes
export function classify(err: unknown): AIError {
  if (err instanceof AIError) return err;

  const e = err as { status?: number; code?: string; message?: string };
  const message = e?.message ?? "unknown AI error";
  if (e?.code === "model_not_found" || (e?.status === 404 && /model/i.test(message))) {
    return new AIError("model_gone", message);
  }
  const byStatus = typeof e?.status === "number" ? BY_STATUS[e.status] : undefined;
  if (byStatus) return new AIError(byStatus, message);

  if (e?.code === "ETIMEDOUT" || e?.code === "ECONNRESET") return new AIError("timeout", message);
  if (/content[_ ]filter|safety/i.test(message)) return new AIError("content_filter", message);
  return new AIError("unknown", message);
}

export const RETRYABLE: AIErrorKind[] = ["rate_limit", "overloaded", "timeout"];

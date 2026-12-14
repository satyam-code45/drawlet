// quick checks before a request; the server's zod schemas are the real rules
export const emailError = (email: string) =>
  /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email.trim()) ? "" : "Enter a valid email address.";

// bcrypt only reads 72 bytes, so the limit is bytes, not letters
export const passwordError = (pw: string) =>
  pw.length < 8 ? "Use at least 8 characters."
  : !pw.trim() ? "A password can't be only spaces."
  : new TextEncoder().encode(pw).length > 72 ? "Use at most 72 characters."
  : !/\p{Lu}/u.test(pw) ? "Add an uppercase letter."
  : !/\p{Ll}/u.test(pw) ? "Add a lowercase letter."
  : !/\p{Nd}/u.test(pw) ? "Add a number."
  : !/[^\p{L}\p{Nd}\s]/u.test(pw) ? "Add a symbol, like ! or #."
  : "";

export const PASSWORD_HINT = "At least 8 characters, with an uppercase and a lowercase letter, a number and a symbol.";

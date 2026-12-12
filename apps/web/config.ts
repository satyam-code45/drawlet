export const SERVER_URL = (process.env.NEXT_PUBLIC_SERVER_URL ?? "http://localhost:8080").trim().replace(/\/+$/, "");

export const API_URL = SERVER_URL;

export function toWebSocketUrl(url: string): string {
  if (url.startsWith("https://")) return `wss://${url.slice(8)}`;
  if (url.startsWith("http://")) return `ws://${url.slice(7)}`;
  return url;
}

export const WS_URL = toWebSocketUrl(SERVER_URL);

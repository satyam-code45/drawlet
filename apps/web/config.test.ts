import { test } from "node:test";
import assert from "node:assert/strict";
import { toWebSocketUrl } from "./config.ts";

test("https becomes wss and http becomes ws", () => {
  assert.equal(toWebSocketUrl("https://drawlet.onrender.com"), "wss://drawlet.onrender.com");
  assert.equal(toWebSocketUrl("http://localhost:8080"), "ws://localhost:8080");
});

test("a websocket url is left alone", () => {
  assert.equal(toWebSocketUrl("wss://drawlet.onrender.com"), "wss://drawlet.onrender.com");
});

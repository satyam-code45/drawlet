import { test } from "node:test";
import assert from "node:assert/strict";
import { modelFor, costOf } from "./models.ts";
import { classify, RETRYABLE } from "./errors.ts";

test("task picks its default model", () => {
  delete process.env.AI_MODEL_DIAGRAM;
  assert.equal(modelFor("diagram"), "gpt-6-luna");
  assert.equal(modelFor("evaluate"), "gpt-5.6-terra");
});

test("env overrides the default, an explicit model overrides env", () => {
  process.env.AI_MODEL_DIAGRAM = "gpt-5.6-sol";
  assert.equal(modelFor("diagram"), "gpt-5.6-sol");
  assert.equal(modelFor("diagram", "gpt-6-astra"), "gpt-6-astra");
  delete process.env.AI_MODEL_DIAGRAM;
});

test("cost uses the per-million price table", () => {
  assert.equal(costOf("gpt-5-nano", 1_000_000, 1_000_000), 0.45);
  assert.equal(costOf("no-such-model", 1000, 1000), 0);
});

test("vendor errors map onto our taxonomy", () => {
  assert.equal(classify({ status: 429, message: "slow down" }).kind, "rate_limit");
  assert.equal(classify({ status: 503, message: "busy" }).kind, "overloaded");
  assert.equal(classify({ status: 401, message: "bad key" }).kind, "auth");
  assert.equal(classify(new Error("weird")).kind, "unknown");
});

test("only transient kinds retry", () => {
  assert.ok(RETRYABLE.includes(classify({ status: 429 }).kind));
  assert.ok(!RETRYABLE.includes(classify({ status: 401 }).kind));
});

test("AIError is recognised structurally, not by instanceof", async () => {
  const { AIError, isAIError } = await import("./errors.ts");
  const err = new AIError("rate_limit", "slow down");
  // same shape across a module boundary, where instanceof would fail
  const copy = Object.assign(Object.create(Object.getPrototypeOf({})), {
    name: "AIError", kind: "rate_limit", message: "slow down",
  });
  assert.ok(isAIError(err));
  assert.ok(isAIError(copy));
  assert.ok(!isAIError(new Error("plain")));
  assert.ok(!isAIError(null));
});

test("model ladder: user choice, then env, then cheapest first, skipping dead ones", async () => {
  const { ladderFor, markDead, checkModels, CANDIDATES } = await import("./models.ts");
  assert.deepEqual(ladderFor("chat"), CANDIDATES.chat);
  process.env.AI_MODEL_CHAT = "gpt-5-nano";
  assert.deepEqual(ladderFor("chat", "mine").slice(0, 2), ["mine", "gpt-5-nano"]);
  await checkModels(async () => ["gpt-5.6-luna", "gpt-4o-mini"]);
  assert.deepEqual(ladderFor("chat"), ["gpt-5.6-luna", "gpt-4o-mini"]);
  markDead("gpt-5.6-luna");
  assert.equal(ladderFor("chat")[0], "gpt-4o-mini");
  delete process.env.AI_MODEL_CHAT;
});

test("a retired model is classified as gone, not retried", async () => {
  const { classify } = await import("./errors.ts");
  assert.equal(classify({ status: 404, code: "model_not_found", message: "The model `x` has been deprecated" }).kind, "model_gone");
  assert.equal(classify({ status: 404, message: "The model `x` does not exist" }).kind, "model_gone");
  assert.equal(classify({ status: 429, message: "slow" }).kind, "rate_limit");
});

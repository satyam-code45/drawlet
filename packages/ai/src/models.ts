export type AITask = "diagram" | "evaluate" | "edit" | "chat";

// usd per 1M tokens
export const PRICES: Record<string, { in: number; out: number }> = {
  "gpt-5-nano": { in: 0.05, out: 0.4 },
  "gpt-4.1-nano": { in: 0.1, out: 0.4 },
  "gpt-6-luna": { in: 0.1, out: 0.5 },
  "gpt-4o-mini": { in: 0.15, out: 0.6 },
  "gpt-5.6-luna": { in: 0.2, out: 1.2 },
  "gpt-5-mini": { in: 0.25, out: 2 },
  "gpt-4.1-mini": { in: 0.4, out: 1.6 },
  "gpt-5.6-terra": { in: 2, out: 12 },
  "gpt-5.6-sol": { in: 4, out: 20 },
  "gpt-6-astra": { in: 10, out: 50 },
};

// cheapest first; reasoning tasks start at a stronger tier
export const CANDIDATES: Record<AITask, string[]> = {
  diagram: ["gpt-6-luna", "gpt-5.6-luna", "gpt-4o-mini"],
  chat: ["gpt-6-luna", "gpt-5.6-luna", "gpt-4o-mini"],
  evaluate: ["gpt-5.6-terra", "gpt-5.6-sol", "gpt-6-astra"],
  edit: ["gpt-5.6-terra", "gpt-5.6-sol", "gpt-6-astra"],
};

// models the provider no longer serves, learned at startup or from a failed call
const dead = new Set<string>();

export const markDead = (model: string) => dead.add(model);

export function ladderFor(task: AITask, override?: string | null): string[] {
  const env = process.env[`AI_MODEL_${task.toUpperCase()}`];
  const all = [override, env, ...CANDIDATES[task]].filter((m): m is string => !!m);
  const live = [...new Set(all)].filter((m) => !dead.has(m));
  return live.length ? live : CANDIDATES[task];
}

export const modelFor = (task: AITask, override?: string | null) => ladderFor(task, override)[0]!;

export function activeModels(): Record<AITask, string> {
  const tasks = Object.keys(CANDIDATES) as AITask[];
  return Object.fromEntries(tasks.map((t) => [t, modelFor(t)])) as Record<AITask, string>;
}

// one models.list call; anything we'd use that the key can't see is marked dead
export async function checkModels(list: () => Promise<string[]>): Promise<void> {
  const available = new Set(await list());
  const wanted = new Set(Object.values(CANDIDATES).flat());
  for (const t of Object.keys(CANDIDATES)) {
    const env = process.env[`AI_MODEL_${t.toUpperCase()}`];
    if (env) wanted.add(env);
  }
  for (const m of wanted) if (!available.has(m)) dead.add(m);
}

export function costOf(model: string, inTokens: number, outTokens: number): number {
  const p = PRICES[model];
  if (!p) return 0;
  return (inTokens * p.in + outTokens * p.out) / 1_000_000;
}

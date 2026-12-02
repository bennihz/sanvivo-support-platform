/**
 * Probe which OpenAI models are usable for structured triage output.
 *
 * Lists the models this key can see, then for each candidate that exists sends one
 * tiny Chat Completions request with a strict json_schema — once with
 * reasoning_effort "low" and once without — and prints ok/error and latency.
 *
 * Usage: npm run check-openai   (reads OPENAI_API_KEY from .env; never prints it)
 */
import "dotenv/config";
import OpenAI from "openai";

const CANDIDATES = [
  "gpt-6-luna",
  "gpt-6.1-terra",
  "gpt-5.6-luna",
  "gpt-5.4-mini",
  "gpt-4.1-mini",
];

const SCHEMA = {
  type: "object",
  properties: {
    category: { type: "string", enum: ["versand", "sonstiges"] },
    ok: { type: "boolean" },
  },
  required: ["category", "ok"],
  additionalProperties: false,
} as const;

type Variant = { label: string; reasoningEffort: "low" | null };
const VARIANTS: Variant[] = [
  { label: "effort=low", reasoningEffort: "low" },
  { label: "no effort ", reasoningEffort: null },
];

function shortError(err: unknown): string {
  if (err instanceof OpenAI.APIError) return `${err.status ?? "?"} ${err.message}`.slice(0, 140);
  if (err instanceof Error) return err.message.slice(0, 140);
  return String(err).slice(0, 140);
}

async function probe(client: OpenAI, model: string, variant: Variant) {
  const started = Date.now();
  try {
    const res = await client.chat.completions.create({
      model,
      messages: [
        { role: "system", content: "Classify the customer message. Answer only with the JSON schema." },
        { role: "user", content: "Wo bleibt mein Paket?" },
      ],
      response_format: {
        type: "json_schema",
        json_schema: { name: "probe", strict: true, schema: SCHEMA },
      },
      ...(variant.reasoningEffort ? { reasoning_effort: variant.reasoningEffort } : {}),
    });
    const ms = Date.now() - started;
    const content = res.choices[0]?.message?.content ?? "";
    const parsed = JSON.parse(content) as { category?: unknown; ok?: unknown };
    const valid = typeof parsed.category === "string" && typeof parsed.ok === "boolean";
    return { ok: valid, ms, detail: valid ? content : `invalid output: ${content.slice(0, 80)}` };
  } catch (err) {
    return { ok: false, ms: Date.now() - started, detail: shortError(err) };
  }
}

async function main() {
  if (!process.env.OPENAI_API_KEY) {
    console.log("OPENAI_API_KEY is not set (.env). Nothing to check — the app runs without AI.");
    return;
  }
  // Explicit options: never let the SDK pick up anything we did not intend.
  const client = new OpenAI({ timeout: 20_000, maxRetries: 0 });

  const available = new Set<string>();
  for await (const m of client.models.list()) available.add(m.id);
  console.log(`Models visible to this key: ${available.size}`);

  for (const model of CANDIDATES) {
    if (!available.has(model)) {
      console.log(`${model.padEnd(16)} not available`);
      continue;
    }
    for (const variant of VARIANTS) {
      const r = await probe(client, model, variant);
      const status = r.ok ? "ok   " : "ERROR";
      console.log(`${model.padEnd(16)} ${variant.label}  ${status} ${String(r.ms).padStart(6)} ms  ${r.detail}`);
    }
  }
}

main().catch((err) => {
  console.error("check-openai failed:", shortError(err));
  process.exitCode = 1;
});

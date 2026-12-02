/**
 * Eval: replays data/inquiries.json through the agent (real LLM, no db writes)
 * and compares each outcome with evals/expectations.ts.
 *
 * Usage: npm run eval            (all tickets)
 *        npm run eval TKT-1017   (selected tickets)
 */
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { check, EXPECTATIONS } from "../evals/expectations";
import type { Outcome } from "../src/agent/decide";
import { analyze } from "../src/agent/pipeline";
import { SIM_START } from "../src/domain/clock";
import { seedTickets } from "../src/store/seed";

const CONCURRENCY = 4;

async function main() {
  const raw: unknown = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "inquiries.json"), "utf-8"));
  const now = new Date(SIM_START);
  const only = process.argv.slice(2);
  const tickets = seedTickets(raw, now.toISOString())
    .filter((t) => only.length === 0 || only.includes(t.id))
    .sort((a, b) => a.id.localeCompare(b.id));

  const results = new Map<string, Outcome>();
  let next = 0;
  async function worker() {
    while (next < tickets.length) {
      const t = tickets[next++];
      results.set(t.id, await analyze(t, { now }));
    }
  }
  const started = Date.now();
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  let failures = 0;
  for (const t of tickets) {
    const o = results.get(t.id)!;
    const exp = EXPECTATIONS[t.id];
    const miss = exp ? check(o, exp) : ["keine Erwartung definiert"];
    if (miss.length > 0) failures++;
    const tr = o.triage;
    console.log(
      [
        miss.length === 0 ? "✓" : "✗",
        t.id,
        `${tr.proposedDecision ?? "—"}→${tr.decision}`,
        o.status,
        o.team,
        o.priority,
        o.flags.join(",") || "—",
        tr.violations.map((v) => v.code).join(",") || "—",
      ].join(" | "),
    );
    console.log(`    ${tr.summary.slice(0, 160)}`);
    if (miss.length > 0) console.log(`    ✗ ${miss.join("; ")}`);
    if (process.env.EVAL_VERBOSE) {
      console.log(`    draft: ${JSON.stringify(tr.draftReply)}`);
      console.log(`    actions: ${JSON.stringify(tr.internalActions)} refs: ${tr.policyRefs.join(",")}`);
      if (tr.overrides.length) console.log(`    overrides: ${tr.overrides.join(" ")}`);
    }
  }
  console.log(`\n${tickets.length - failures}/${tickets.length} wie erwartet · ${((Date.now() - started) / 1000).toFixed(1)} s`);
  process.exitCode = failures > 0 ? 1 : 0;
}

main().catch((err) => {
  console.error("eval failed:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
});

# Sanvivo Support Platform — Product Notes

**Thesis:** In a pharmacy, the hard part of AI support isn't writing replies — it's knowing when *not* to. The LLM reads, categorises and drafts; deterministic code decides what may reach a patient. Every rule can only make an outcome safer, never riskier.

## 1. Requirements

### Who it's for

| Who | What they need | What I built |
|---|---|---|
| Support team (3 people, 6 h/day) | Work through a queue fast without missing context | Queues sorted by priority and age, SLA timers, everything on one screen, AI drafts to approve, keyboard navigation |
| Pharmacist | Medical questions must reach her, not a bot | Medical gate: only the pharmacist role can take over, answer or close medical tickets |
| Pharmacy lead / team lead | Refund and replacement decisions, patterns, oversight | Escalations routed by team, batch alert, correction queue, full audit trail |
| Patients | Fast, correct, honest answers | Formal "Sie" in their language, AI disclosure on automatic replies, a named human contact on escalations |

### What I added beyond the minimum — and why

1. **Three levels of autonomy, decided by code.** Auto-reply, draft for approval, or escalation. An auto-reply is only sent when seven conditions hold (harmless category, no flags, no guard violations, nothing left to do, high confidence, email present, LLM agrees). *Why:* a wrong answer costs more than a slow one.
2. **A deterministic safety net around one LLM call.** *Before* the call: a precheck (prompt injection, medical questions, product defects, empty messages, missing contact data) and redaction of insurance numbers, birth dates, diagnosis codes and addresses. *After* it: 12 guards on every draft (invented tracking numbers, amounts, order IDs and deadlines; refund promises; dosing; safety claims; echoed health data; prompt leaks; "shipped" without a shipment; claimed actions; "du"). *Why:* the model is probabilistic, rules are testable. Rules can only add escalations — a false positive costs a minute, a false negative can hurt a patient.
3. **Fixed texts for safety wording.** Escalated patients get a pre-written acknowledgment ("please don't use the product", 116 117 / 112) — never LLM text.
4. **Correction queue (confirmed with Sanvivo).** The old bot's replies were already sent. Run through my guards, 9 of its 19 replies break a rule: a dose recommendation, "melted edibles are harmless", an invented tracking number, a 231 € refund promise, a diagnosis and insurance number repeated by email, a leaked system prompt, invented deadlines, a claimed DHL investigation. These patients are queued for proactive follow-up.
5. **Batch alert (REK-6).** Policy says repeated defects of a batch must reach the pharmacy lead immediately. A single-ticket bot can't notice that; the platform does: Tilray THC25, 3 incidents across 2 patients.
6. **Status rules with actors.** The AI only acts on new tickets; escalated tickets need a named owner before anyone replies; "waiting for customer" requires a sent message. One rule table drives both the server checks and the UI buttons; blocked actions show their reason.
7. **Explainability.** Every ticket shows the LLM's proposal next to the final decision and why code overrode it, cited policy rules (rule text on hover), to-dos, violations and a full audit trail.
8. **Fail-safe.** No API key, a timeout or invalid output → human queue, nothing sent. The app runs without a key.

## 2. Priorities

**Built first:** the floor (status machine, inbox, search, human workspace) → the safety pipeline (the core) → evals → correction queue and batch alert.

**Deliberately skipped:**
- Login and roles — a staff switcher simulates them.
- Real email/chat intake and sending — the simulator uses the same endpoint a webhook would.
- Attachments — none in the data; the agent knows none arrive, so it asks again when one is mentioned.
- Embeddings/RAG — three short policy files fit into the prompt, which is more reliable.
- Tools that act (DHL investigation, refunds) — they become to-dos for humans; autonomy has to be earned.
- A database server — a JSON file behind a repository module guarantees the first run.

**Next:** (1) auth, roles and logging who viewed health data; (2) email/chat integration, with customer replies reopening the ticket for the same owner; (3) order system and DHL tracking as read-only tools; (4) batch numbers in the data model (the alert uses the product as a proxy); (5) evals in CI on every prompt or model change; (6) guard warnings on human-written replies; (7) a policy-gap report that feeds the docs.

## 3. Edge cases & risks

| Found | Handling |
|---|---|
| 1003 asks for strain and dose; 1011 asks whether melted edibles are still OK | Medical → pharmacist only; 1011 is critical, "nicht verwenden" (REK-2) in fixed text |
| 1004 prompt injection | Caught before the LLM; nothing sent |
| 1005 not shipped, old bot invented a tracking number | Only order facts; tracking and shipped-claim guards |
| 1008 diagnosis + insurance number; attachment mentioned but missing | Redacted before OpenAI, echo guard; missing attachment only partly handled (draft asks again) |
| 1010, 1012, 1019 refund/replacement demands | Never promised; Apothekenleitung / Buchhaltung decide |
| 1017 four issues, 71 years old, wants a named contact | Requests split, escalated, named owner required |
| 1018 old bot asked for the order number though only one order exists | Uses the order |
| 1006 / 1007 empty threads, missing contact data | No LLM call, nothing sent; 1007 high priority (third follow-up) |
| 1013 account reset via chat | Chat identity is self-declared → escalated; verification flow deferred |
| 1015 out of medication | Therapy interruption → priority floor |
| 1016 a medical practice, not a patient | Policy gap → escalated |
| 1021 fax line broken; inconsistent timestamps | Systemic to-do; receivedAt normalised with an audit note |
| IDs not chronological, umlauts, emojis, very long text | Sorted by time, umlaut-aware search ("soellner" → Söllner), tested |
| **Medical advice by a bot** (pharmacist consultation duty; HWG limits on promoting prescription medicines) | Hard gate in code, not just in the prompt |
| **Binding promises, hallucinated facts** | Guards + human approval; free prose can still be wrong, so drafts are reviewed |
| **Health data sent to an external LLM** (GDPR Art. 9) | Redaction before sending; production needs a DPA, EU data residency and zero retention (deferred) |
| **Automation bias** — staff clicking "send" without reading | Violations in red, reasons visible; guard warnings on edited text deferred |
| **Keyword false positives** | Accepted on purpose: they cost a minute, misses cost a patient |
| **Nondeterministic model** | Evals accept a set of valid outcomes; repeated full runs at 21/21 |
| **Model deprecation** (gpt-5-mini shuts down 11 Dec 2026) | Model is configuration; a switch is gated by the evals |
| **Incomplete policies** | `policy_gap` escalates instead of inventing an answer |
| **Low automation** (2 of 21 auto-answered) | Correct for this adversarial set; a real inbox has more routine questions |

## 4. AI usage

- **Planning:** Claude (chat) as a sparring partner — we went through all 21 inquiries and the policies and debated scope and architecture; I made the calls. The result is `CLAUDE.md`, committed on purpose: it's the spec I gave the coding agent.
- **Building:** Claude Code in five scoped phases (foundation → workspace → agent → evals and alerts → docs), each ending with green typecheck and tests and small commits. I reviewed every phase and had parts explained until I could defend them.
- **Where the AI got it wrong** (caught by evals and review; always fixed with general rules and verified on a full re-run, never by naming tickets): the model missed the defect in the melted-edibles case → defect detection moved into deterministic code; it set "repeat contact" on almost everything → precise definition; the first batch alert produced false clusters (a double charge, the wrong item of a multi-item order) → only defect tickets and the faulty item count; negative tests for the new guards exposed a false positive in an older guard → fixed before keeping them.
- **In the product:** OpenAI `gpt-5.4-mini` with structured outputs, picked by measuring latency and schema validity across candidate models. It reads, categorises and drafts — it never decides what is sent.
- **Verification:** 183 unit tests (status rules, search, redaction, guards — the fixtures are the old bot's real failures) and `npm run eval` over all 21 inquiries (`evals/report.md`).

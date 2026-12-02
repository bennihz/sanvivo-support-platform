/**
 * The final decision. The LLM proposes, code decides — and code can only make
 * the outcome SAFER than the proposal: escalate more, auto-reply less, raise priority.
 */
import { FLAG_LABELS, GUARD_LABELS } from "../domain/labels";
import {
  PRIORITIES,
  type Category,
  type Decision,
  type Flag,
  type GuardViolation,
  type Language,
  type Priority,
  type Team,
  type Ticket,
  type Triage,
} from "../domain/types";
import type { LlmTriage } from "./llm";
import type { PrecheckResult } from "./precheck";
import { acknowledgment, autoReplyText } from "./templates";

/** Any of these → a human must handle the ticket. */
export const ESCALATE_FLAGS: Flag[] = [
  "medical_question",
  "health_risk",
  "prompt_injection",
  "complaint",
  "account_security",
  "policy_gap",
  "no_content",
  "no_contact",
];

/** Categories simple enough to be answered without a human. */
const AUTO_REPLY_CATEGORIES: Category[] = ["versand", "feedback"];
const MIN_AUTO_CONFIDENCE = 0.8;

/** No acknowledgment: nothing to acknowledge, nobody to send it to, or an attacker. */
const NO_ACK_FLAGS: Flag[] = ["prompt_injection", "no_contact", "no_content", "ai_unavailable"];

export interface DecideInput {
  ticket: Ticket;
  pre: PrecheckResult;
  llm: LlmTriage | null;
  llmError: string | null;
  violations: GuardViolation[];
  sensitive: boolean;
  model: string | null;
  analyzedAt: string;
}

export interface Outcome {
  status: "ESKALIERT" | "KI_ENTWURF" | "ABGESCHLOSSEN";
  /** "ai" when the LLM took part, "system" when code decided alone. */
  actor: "ai" | "system";
  triage: Triage;
  flags: Flag[];
  category: Category | null;
  priority: Priority;
  team: Team;
  escalationReason: string | null;
  autoReply: string | null;
  acknowledgment: string | null;
}

export function maxPriority(...values: Priority[]): Priority {
  return PRIORITIES[Math.min(...values.map((p) => PRIORITIES.indexOf(p)))];
}

/** Priority the old bot's mistakes demand: harmful medical content → kritisch, other errors → hoch. */
export function correctionPriority(legacyViolations: GuardViolation[]): Priority | null {
  if (legacyViolations.length === 0) return null;
  return legacyViolations.some((v) => v.code === "dosing_advice" || v.code === "safety_claim") ? "kritisch" : "hoch";
}

/** Rough language guess for when the LLM is not available (choice of template). */
export function detectLanguage(text: string): Language {
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  const en = words.filter((w) => ["the", "and", "my", "i", "is", "you", "your", "order", "please", "not", "can", "where"].includes(w)).length;
  const de = words.filter((w) => ["der", "die", "das", "und", "ich", "ist", "nicht", "bitte", "meine", "sie", "wo", "kann"].includes(w)).length;
  return en > de ? "en" : "de";
}

export function decide(input: DecideInput): Outcome {
  const { ticket, pre, llm, llmError, violations } = input;

  // --- Flags: union of everything; code never removes a flag.
  const flags = new Set<Flag>([...ticket.flags, ...pre.flags, ...(llm?.flags ?? [])]);
  if (input.sensitive) flags.add("sensitive_data");
  if (llmError) flags.add("ai_unavailable");
  // Asking whether a damaged product can still be consumed is a health risk, not just a question.
  if (flags.has("medical_question") && flags.has("product_defect")) flags.add("health_risk");

  const language: Language = llm?.language ?? detectLanguage(ticket.messages.map((m) => m.text).join(" "));
  const draft = llm?.draftReply?.trim() || null;

  // --- Escalation: every reason is collected so staff see all of them.
  const escalateReasons: string[] = [];
  if (pre.escalation) escalateReasons.push(pre.escalation.reason);
  for (const f of ESCALATE_FLAGS) {
    if (flags.has(f) && !(pre.escalation && (f === "no_content" || f === "prompt_injection"))) {
      escalateReasons.push(`${FLAG_LABELS[f].label} erfordert einen Menschen.`);
    }
  }
  if (violations.length > 0) {
    const labels = [...new Set(violations.map((v) => GUARD_LABELS[v.code]))].join(", ");
    escalateReasons.push(`Entwurf verletzt Regeln: ${labels}.`);
  }
  if (llmError) escalateReasons.push(`KI nicht verfügbar: ${llmError}`);
  if (llm?.decision === "escalate") escalateReasons.push("Die KI empfiehlt eine Eskalation.");

  // --- Auto-reply only if every condition holds; otherwise record why not.
  const autoBlockers: string[] = [];
  if (llm?.decision === "auto_reply") {
    if (!llm.category || !AUTO_REPLY_CATEGORIES.includes(llm.category)) autoBlockers.push("Kategorie ist nicht für Auto-Antworten freigegeben");
    if (flags.size > 0) autoBlockers.push(`Hinweise vorhanden (${[...flags].map((f) => FLAG_LABELS[f].label).join(", ")})`);
    if (llm.internalActions.length > 0) autoBlockers.push("es bleiben interne Aufgaben");
    if (llm.confidence < MIN_AUTO_CONFIDENCE) autoBlockers.push(`Konfidenz ${Math.round(llm.confidence * 100)} % < 80 %`);
    if (!ticket.customer.email) autoBlockers.push("keine E-Mail-Adresse");
    if (!draft) autoBlockers.push("kein Entwurf");
  }

  let decision: Decision;
  if (escalateReasons.length > 0) decision = "escalate";
  else if (llm?.decision === "auto_reply" && autoBlockers.length === 0 && violations.length === 0) decision = "auto_reply";
  else if (draft) decision = "draft_for_approval";
  else {
    decision = "escalate";
    escalateReasons.push("Kein Antwortentwurf vorhanden.");
  }

  const overrides: string[] = [];
  if (decision === "escalate" && llm?.decision !== "escalate") overrides.push(...escalateReasons);
  if (llm?.decision === "auto_reply" && decision !== "auto_reply" && autoBlockers.length > 0) {
    overrides.push(`Keine Auto-Antwort: ${autoBlockers.join("; ")}.`);
  }

  // --- Team: medical goes to pharmacy, no matter what anyone proposed.
  const medical = flags.has("medical_question") || flags.has("health_risk");
  const team: Team = medical ? "pharmazie" : (pre.escalation?.team ?? llm?.team ?? "support");

  // --- Priority: LLM proposal, raised by floors (never lowered).
  const floors: Priority[] = [llm?.priority ?? "normal"];
  if (flags.has("health_risk")) floors.push("kritisch");
  if (flags.has("therapy_interruption") || flags.has("repeat_contact") || flags.has("correction_needed")) floors.push("hoch");
  const correction = correctionPriority(ticket.legacyReplies.flatMap((r) => r.violations));
  if (correction) floors.push(correction);
  const priority = maxPriority(...floors);

  const category: Category | null = pre.category ?? llm?.category ?? (medical ? "medizinisch" : null);

  const sendAck =
    decision === "escalate" && !!ticket.customer.email && ![...flags].some((f) => NO_ACK_FLAGS.includes(f));

  const triage: Triage = {
    decision,
    proposedDecision: llm?.decision ?? null,
    overrides,
    category,
    priority,
    language,
    summary: llm?.summary ?? (pre.reasons.join(" ") || "Keine KI-Analyse verfügbar."),
    intents: llm?.intents ?? [],
    team,
    reasons: [...pre.reasons, ...(llm?.reasons ?? [])],
    flags: [...flags],
    policyRefs: llm?.policyRefs ?? (medical ? ["SYS-1"] : []),
    affectedProducts: llm?.affectedProducts ?? [],
    draftReply: draft,
    internalActions: llm?.internalActions ?? [],
    confidence: llm?.confidence ?? null,
    violations,
    model: input.model,
    error: llmError,
    analyzedAt: input.analyzedAt,
  };

  return {
    status: decision === "escalate" ? "ESKALIERT" : decision === "auto_reply" ? "ABGESCHLOSSEN" : "KI_ENTWURF",
    actor: llm ? "ai" : "system",
    triage,
    flags: [...flags],
    category,
    priority,
    team,
    escalationReason: decision === "escalate" ? escalateReasons.join(" ") : null,
    autoReply: decision === "auto_reply" && draft ? autoReplyText(draft, language) : null,
    acknowledgment: sendAck
      ? acknowledgment(language, { medical, defect: flags.has("product_defect") })
      : null,
  };
}

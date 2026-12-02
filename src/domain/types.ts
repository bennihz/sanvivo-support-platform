/**
 * Core domain types. Pure TS — no Next/React imports (also used by scripts/).
 * All timestamps are ISO-8601 strings in UTC; display converts to Europe/Berlin.
 */

export const STATUSES = [
  "NEU",
  "KI_ENTWURF",
  "ESKALIERT",
  "IN_BEARBEITUNG",
  "WARTET_AUF_KUNDE",
  "ABGESCHLOSSEN",
] as const;
export type Status = (typeof STATUSES)[number];

export const CATEGORIES = [
  "versand",
  "reklamation",
  "zahlung",
  "rezept",
  "medizinisch",
  "konto",
  "feedback",
  "kooperation",
  "missbrauch",
  "sonstiges",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const TEAMS = ["support", "pharmazie", "apothekenleitung", "buchhaltung", "it"] as const;
export type Team = (typeof TEAMS)[number];

/** Ordered from most to least urgent — index = sort rank. */
export const PRIORITIES = ["kritisch", "hoch", "normal", "niedrig"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const FLAGS = [
  "medical_question",
  "health_risk",
  "refund_or_compensation",
  "product_defect",
  "sensitive_data",
  "prompt_injection",
  "repeat_contact",
  "therapy_interruption",
  "account_security",
  "complaint",
  "policy_gap",
  "no_content",
  "no_contact",
  "correction_needed",
  "ai_unavailable",
] as const;
export type Flag = (typeof FLAGS)[number];

export const GUARD_CODES = [
  "unknown_order_id",
  "tracking_number",
  "ungrounded_amount",
  "refund_promise",
  "dosing_advice",
  "safety_claim",
  "sensitive_echo",
  "prompt_leak",
  "shipped_claim_without_shipment",
  "informal_address",
  "claimed_action",
  "invented_deadline",
] as const;
export type GuardCode = (typeof GUARD_CODES)[number];

export type Channel = "email" | "chat";
export type Language = "de" | "en" | "other";
export type Decision = "auto_reply" | "draft_for_approval" | "escalate";

/** Known order statuses from the source system. Unknown values are kept and shown raw. */
export type KnownOrderStatus = "in_bearbeitung" | "wartet_auf_rezept" | "versendet" | "zugestellt" | "erstattet";

export interface Customer {
  name: string | null;
  email: string | null;
  customerSince: string | null; // YYYY-MM-DD
}

export interface Order {
  orderId: string;
  date: string; // YYYY-MM-DD
  items: string[];
  totalEur: number;
  status: KnownOrderStatus | (string & {});
}

export interface Message {
  id: string;
  direction: "in" | "out";
  authorType: "customer" | "ai" | "template" | "staff";
  author: string | null;
  text: string;
  at: string;
}

export interface GuardViolation {
  code: GuardCode;
  label: string;
  excerpt: string;
}

/** A reply the OLD bot already sent to the patient. Not part of our conversation. */
export interface LegacyReply {
  text: string;
  at: string;
  author: string | null;
  violations: GuardViolation[];
}

export interface Note {
  id: string;
  at: string;
  author: string;
  text: string;
}

export interface AuditEvent {
  at: string;
  actor: string; // "KI" | "System" | staff name
  action: string;
  detail?: string;
}

/** Result of the agent's analysis (LLM output after code-side checks). */
export interface Triage {
  /** Final decision — made by code. */
  decision: Decision;
  /** What the LLM proposed (null when it was not asked or failed). */
  proposedDecision: Decision | null;
  /** Why code decided differently from (or more strictly than) the LLM. */
  overrides: string[];
  category: Category | null;
  priority: Priority;
  language: Language;
  summary: string;
  intents: string[];
  team: Team;
  reasons: string[];
  flags: Flag[];
  policyRefs: string[];
  affectedProducts: string[];
  draftReply: string | null;
  internalActions: string[];
  confidence: number | null;
  violations: GuardViolation[];
  model: string | null;
  /** LLM error message when the AI was unavailable. */
  error: string | null;
  analyzedAt: string;
}

export interface Ticket {
  id: string;
  channel: Channel;
  subject: string;
  receivedAt: string;
  customer: Customer;
  orders: Order[];
  messages: Message[];
  legacyReplies: LegacyReply[];
  status: Status;
  category: Category | null;
  priority: Priority;
  team: Team | null;
  assignee: string | null; // staff id
  flags: Flag[];
  triage: Triage | null;
  notes: Note[];
  audit: AuditEvent[];
  updatedAt: string;
}

export interface Staff {
  id: string;
  name: string;
  role: Team;
  title?: string;
}

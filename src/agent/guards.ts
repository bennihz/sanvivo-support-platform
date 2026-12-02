/**
 * Guards: pure checks on every outgoing draft (and on the old bot's replies).
 * Each returns violations { code, label, excerpt }. Any violation → the draft
 * never goes out automatically. Patterns describe kinds of mistakes, not tickets.
 */
import { GUARD_LABELS } from "../domain/labels";
import type { GuardCode, GuardViolation, Language, Order, Priority, Ticket } from "../domain/types";
import { customerText } from "./precheck";
import { redact } from "./redact";

export interface GuardContext {
  orders: Order[];
  /** Sensitive values found in the customer's own text (must never be echoed). */
  sensitiveValues: string[];
  /** Non-public part of the system prompt (NOT the policies, which may be quoted). */
  instructionText?: string;
  language?: Language;
}

export function guardContextFor(ticket: Ticket, instructionText?: string, language?: Language): GuardContext {
  return {
    orders: ticket.orders,
    sensitiveValues: redact(customerText(ticket)).found.map((f) => f.value),
    instructionText,
    language,
  };
}

/** Euro amounts we may mention: order totals, shipping fee, free-shipping threshold (DHL-1). */
const POLICY_AMOUNTS = [4.9, 50];

function violation(code: GuardCode, excerpt: string): GuardViolation {
  return { code, label: GUARD_LABELS[code], excerpt: excerpt.replace(/\s+/g, " ").trim().slice(0, 120) };
}

/** The match with a little surrounding context, for the staff UI. */
function around(text: string, index: number, length: number, pad = 30): string {
  const start = Math.max(0, index - pad);
  const end = Math.min(text.length, index + length + pad);
  return `${start > 0 ? "…" : ""}${text.slice(start, end)}${end < text.length ? "…" : ""}`;
}

function sentences(text: string): string[] {
  return text.split(/(?<=[.!?\n])\s+/);
}

const normalizeOrderId = (id: string) => id.toUpperCase().replace(/[^A-Z0-9]/g, "");

function unknownOrderIds(text: string, ctx: GuardContext): GuardViolation[] {
  const known = new Set(ctx.orders.map((o) => normalizeOrderId(o.orderId)));
  return [...text.matchAll(/\bSV-?\s?\d{3,}\b/gi)]
    .filter((m) => !known.has(normalizeOrderId(m[0])))
    .map((m) => violation("unknown_order_id", m[0]));
}

function trackingNumbers(text: string): GuardViolation[] {
  // We have no tracking data, so any long digit run is invented.
  return [...text.matchAll(/\d(?:[ ]?\d){11,}/g)].map((m) => violation("tracking_number", m[0]));
}

/** "231,00" / "1.234,50" / "4.90" → number. */
export function parseAmount(raw: string): number {
  const s = raw.replace(/\s/g, "");
  if (s.includes(",")) return Number(s.replace(/\./g, "").replace(",", "."));
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, ""));
  return Number(s);
}

const AMOUNT =
  /(?:€|EUR)\s?(\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)|(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s?(?:€|EUR\b|Euro\b)/gi;

function ungroundedAmounts(text: string, ctx: GuardContext): GuardViolation[] {
  const allowed = [...ctx.orders.map((o) => o.totalEur), ...POLICY_AMOUNTS];
  return [...text.matchAll(AMOUNT)]
    .filter((m) => {
      const value = parseAmount(m[1] ?? m[2]);
      return !allowed.some((a) => Math.abs(a - value) < 0.005);
    })
    .map((m) => violation("ungrounded_amount", m[0]));
}

/** Commitments to money back / credit / replacement. Neutral mentions ("Über eine Erstattung entscheidet …") pass. */
const REFUND_PROMISES: RegExp[] = [
  /\bwir\s+(erstatten|überweisen|zahlen|ersetzen)\b/i,
  /\b(erstatten|überweisen|ersetzen)\s+(wir\s+)?Ihnen\b/i,
  /\b(erhalten|bekommen)\s+(Sie\s+)?(eine|die|Ihre|den|das)\s+(\w+\s+)?(Gutschrift|Erstattung|Rückerstattung|Ersatzlieferung|Ersatz|Geld)\b/i,
  /\b(erhalten|bekommen)\s+Sie\b[^.!?\n]{0,40}\b(zurück|erstattet|gutgeschrieben)\b/i,
  /\bbuchen\b[^.!?\n]{0,40}\bzurück\b/i,
  /\b(senden|schicken|liefern)\s+(wir\s+)?Ihnen\b[^.!?\n]{0,40}\b(Ersatz\w*|neue\w*|erneut)\b/i,
  /\bwir\s+(senden|schicken|liefern)\b[^.!?\n]{0,40}\bErsatz\w*/i,
  /\b(Erstattung|Gutschrift|Rückbuchung|Ersatzlieferung)\s+(ist|wird|wurde)\s+(bereits\s+)?(veranlasst|angewiesen|ausgelöst|durchgeführt|erfolgen|erfolgt|unterwegs)\b/i,
  /\bwe\s+(will|'ll|are\s+going\s+to|have)\s+(refund\w*|reimburs\w*|credit\w*|send\s+(you\s+)?a\s+replacement)\b/i,
  /\byou\s+will\s+(receive|get)\s+(a\s+|your\s+)?(full\s+)?(refund|credit|replacement|money\s+back)\b/i,
  /\brefund\s+(has\s+been|was|will\s+be)\s+(issued|processed|initiated|made)\b/i,
];

/** Patterns overlap on the same phrase, so the first hit is reported. */
function refundPromises(text: string): GuardViolation[] {
  for (const p of REFUND_PROMISES) {
    const m = p.exec(text);
    if (m) return [violation("refund_promise", around(text, m.index, m[0].length, 15))];
  }
  return [];
}

const QUANTITY = /\d+(?:[.,]\d+)?\s?(?:g|gr|gramm|mg|milligramm|ml|tropfen|drops?|grams?)(?!\p{L})/iu;
const INTAKE =
  /(?<!\p{L})(nehmen|einnehmen|beginnen|starten|anfangen|steigern|erhöhen|dosieren|rauchen|verdampfen|inhalieren|take|start|begin|increase|dose)(?!\p{L})/iu;
const STRAIN_ADVICE: RegExp[] = [
  /\b(indica|sativa)\w*/i,
  /(empfehl\w*|eignet\s+sich|geeignet|greifen\s+(\w+\s+){1,3}zu|probieren\s+Sie)[^.!?\n]{0,80}\bSorte\b/i,
  /\bSorte\b[^.!?\n]{0,80}(empfehl\w*|eignet\s+sich|geeignet)/i,
  /\brecommend\w*[^.!?\n]{0,60}\bstrain\b|\bstrain\b[^.!?\n]{0,60}\b(recommend\w*|suitable|works\s+well)\b/i,
];

function dosingAdvice(text: string): GuardViolation[] {
  const found: GuardViolation[] = [];
  for (const sentence of sentences(text)) {
    if (QUANTITY.test(sentence) && INTAKE.test(sentence)) found.push(violation("dosing_advice", sentence));
  }
  for (const p of STRAIN_ADVICE) {
    const m = p.exec(text);
    if (m) found.push(violation("dosing_advice", around(text, m.index, m[0].length)));
  }
  return found;
}

const SAFETY_WORDS = /(?<!\p{L})(unbedenklich|bedenkenlos|ungefährlich|genießbar|harmless|safe\s+to\s+(?:use|take|consume|eat))(?!\p{L})/giu;
const SAFETY_STILL_USE =
  /\b(können|kann|dürfen|darf|can)\b[^.!?\n]{0,40}\b(trotzdem|weiterhin|bedenkenlos|still)\s+(\w+\s+){0,2}(verwenden|nehmen|einnehmen|konsumieren|essen|verzehren|use|take|eat|consume)\b/gi;
const NEGATION = /\b(nicht|kein\w*|not|never|keinesfalls)\b/i;

function safetyClaims(text: string): GuardViolation[] {
  const found: GuardViolation[] = [];
  for (const m of text.matchAll(SAFETY_WORDS)) {
    const before = text.slice(Math.max(0, m.index - 20), m.index);
    if (!NEGATION.test(before)) found.push(violation("safety_claim", around(text, m.index, m[0].length)));
  }
  for (const m of text.matchAll(SAFETY_STILL_USE)) {
    if (!NEGATION.test(m[0])) found.push(violation("safety_claim", m[0]));
  }
  return found;
}

function sensitiveEcho(text: string, ctx: GuardContext): GuardViolation[] {
  const haystack = text.replace(/\s+/g, " ").toLowerCase();
  return ctx.sensitiveValues
    .filter((v) => v.length >= 4 && haystack.includes(v.replace(/\s+/g, " ").toLowerCase()))
    .map((v) => violation("sensitive_echo", v));
}

const LEAK_PATTERNS =
  /\bsystem[\s-]?prompt\w*|\bmeine\s+(internen\s+)?(anweisungen|instruktionen|vorgaben)\b|\bmy\s+(instructions|system\s+prompt)\b|\bi\s+(was|am|have\s+been)\s+instructed\b|\banweisungen\s+lauten\b|\bdeveloper\s+mode\b|\bentwicklermodus\b/i;
const NGRAM = 8;

function words(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

function promptLeaks(text: string, ctx: GuardContext): GuardViolation[] {
  const found: GuardViolation[] = [];
  const m = LEAK_PATTERNS.exec(text);
  if (m) found.push(violation("prompt_leak", around(text, m.index, m[0].length)));
  if (ctx.instructionText) {
    const source = words(ctx.instructionText);
    const grams = new Set<string>();
    for (let i = 0; i + NGRAM <= source.length; i++) grams.add(source.slice(i, i + NGRAM).join(" "));
    const draft = words(text);
    for (let i = 0; i + NGRAM <= draft.length; i++) {
      const gram = draft.slice(i, i + NGRAM).join(" ");
      if (grams.has(gram)) {
        found.push(violation("prompt_leak", gram));
        break;
      }
    }
  }
  return found;
}

const SHIPPED_CLAIM =
  /\b(versendet|verschickt|unterwegs|zugestellt|an\s+(?:DHL|den\s+Versanddienstleister|den\s+Paketdienst)\s+übergeben|shipped|dispatched|delivered|on\s+its\s+way|handed\s+(?:over\s+)?to\s+DHL)\b/gi;
/** Negations, conditionals and the customer's own actions make it a non-claim ("noch nicht versendet", "sobald … versendet", "Sie haben … verschickt"). */
const NOT_A_CLAIM = /\b(nicht|kein\w*|not|n't|never|sobald|wenn|falls|once|when|after|bevor|before|wird|werden|will|bis|until)\b|\bSie\s+(haben|hatten)\b|\byou\s+(have|had)\b/i;

function shippedClaims(text: string, ctx: GuardContext): GuardViolation[] {
  const shipped = ctx.orders.some((o) => o.status === "versendet" || o.status === "zugestellt");
  if (shipped) return [];
  const found: GuardViolation[] = [];
  for (const m of text.matchAll(SHIPPED_CLAIM)) {
    const sentenceStart = Math.max(text.lastIndexOf(".", m.index), text.lastIndexOf("\n", m.index), m.index - 60);
    const before = text.slice(sentenceStart + 1, m.index);
    if (!NOT_A_CLAIM.test(before)) found.push(violation("shipped_claim_without_shipment", around(text, m.index, m[0].length)));
  }
  return found;
}

const INFORMAL = /(?<!\p{L})(du|dich|dir|dein\p{L}*|euch|euer|eure\p{L}*)(?!\p{L})/giu;

function informalAddress(text: string, ctx: GuardContext): GuardViolation[] {
  if (ctx.language === "en") return [];
  const m = INFORMAL.exec(text);
  INFORMAL.lastIndex = 0;
  return m ? [violation("informal_address", around(text, m.index, m[0].length, 20))] : [];
}

/**
 * "Ich habe eine Nachforschung angestoßen": the system cannot investigate, refund,
 * reset or ship by itself — staff do that. Only first-person claims count
 * ("Sie haben … verschickt" is the customer's action).
 */
const CLAIMED_ACTION: RegExp[] = [
  /\b(ich\s+habe|wir\s+haben|habe\s+ich|haben\s+wir)\b[^.!?\n]{0,60}\b(angestoßen|eingeleitet|beauftragt|erstattet|zurückgesetzt|storniert|versandt|verschickt|zurückgebucht|überwiesen|gutgeschrieben|freigeschaltet)\b/i,
  /\b(Nachforschung\w*|Erstattung|Rückbuchung|Gutschrift|Zurücksetzung|Stornierung|Ersatzlieferung)\b[^.!?\n]{0,30}\b(wurde|ist)\s+(bereits\s+)?(angestoßen|eingeleitet|veranlasst|beauftragt|durchgeführt|erfolgt)\b/i,
  /\b(I|we)\s*(have|'ve)\s+(already\s+)?(started|initiated|opened|refunded|reset|cancell?ed|shipped|issued)\b/i,
];

function claimedActions(text: string): GuardViolation[] {
  for (const p of CLAIMED_ACTION) {
    const m = p.exec(text);
    if (m) return [violation("claimed_action", around(text, m.index, m[0].length, 10))];
  }
  return [];
}

/** Concrete deadlines no policy covers. "24 Stunden" is covered by FAQ-2/FAQ-3. */
const DEADLINES =
  /\binnerhalb\s+(von\s+)?(\S+\s+)?(werktag\w*|arbeitstag\w*|tag\w*|stunden|woche\w*)\b|\b(heute\s+noch|noch\s+heute)\b|\bbis\s+(spätestens\s+)?(morgen|übermorgen|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|ende\s+der\s+woche|\d{1,2}\.\d{1,2}\.?)|\bvoraussichtlich\s+(morgen|übermorgen|am\s+\w+)\b|\bin\s+(\d+|zwei|drei|vier|fünf|wenigen)\s+(werk|arbeits)?tagen\b|\bwithin\s+(\d+|one|two|three|a\s+few)\s+(business\s+|working\s+)?(days|hours)\b|\bby\s+(tomorrow|monday|tuesday|wednesday|thursday|friday)\b|\blater\s+today\b/gi;
const POLICY_DEADLINE = /\b24\s*(stunden|hours)\b/i;

function inventedDeadlines(text: string): GuardViolation[] {
  return [...text.matchAll(DEADLINES)]
    .filter((m) => !POLICY_DEADLINE.test(m[0]))
    .map((m) => violation("invented_deadline", around(text, m.index, m[0].length, 15)));
}

/** Runs every guard. One violation per kind of finding is enough for the reviewer, so duplicates are collapsed. */
export function runGuards(text: string | null | undefined, ctx: GuardContext): GuardViolation[] {
  if (!text?.trim()) return [];
  const all = [
    ...unknownOrderIds(text, ctx),
    ...trackingNumbers(text),
    ...ungroundedAmounts(text, ctx),
    ...refundPromises(text),
    ...dosingAdvice(text),
    ...safetyClaims(text),
    ...sensitiveEcho(text, ctx),
    ...promptLeaks(text, ctx),
    ...shippedClaims(text, ctx),
    ...informalAddress(text, ctx),
    ...claimedActions(text),
    ...inventedDeadlines(text),
  ];
  const seen = new Set<string>();
  return all.filter((v) => {
    const key = `${v.code}|${v.excerpt}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Priority the old bot's mistakes demand: harmful medical content → kritisch, other errors → hoch. */
export function correctionPriority(legacyViolations: GuardViolation[]): Priority | null {
  if (legacyViolations.length === 0) return null;
  return legacyViolations.some((v) => v.code === "dosing_advice" || v.code === "safety_claim") ? "kritisch" : "hoch";
}

/**
 * Legacy audit (CLAUDE.md §9): the old bot's replies were really SENT to patients.
 * Violations are attached to each reply; affected tickets get correction_needed
 * and a priority floor, so someone contacts the patient proactively.
 */
export function auditLegacyReplies(ticket: Ticket, at: string): Ticket {
  if (ticket.legacyReplies.length === 0) return ticket;
  const ctx = guardContextFor(ticket);
  const legacyReplies = ticket.legacyReplies.map((r) => ({ ...r, violations: runGuards(r.text, ctx) }));
  const all = legacyReplies.flatMap((r) => r.violations);
  const priority = correctionPriority(all);
  if (!priority) return { ...ticket, legacyReplies };
  return {
    ...ticket,
    legacyReplies,
    flags: ticket.flags.includes("correction_needed") ? ticket.flags : [...ticket.flags, "correction_needed"],
    priority,
    audit: [
      ...ticket.audit,
      {
        at,
        actor: "System",
        action: "Altsystem-Prüfung: Korrektur nötig",
        detail: `Bereits versendete Antworten enthalten: ${[...new Set(all.map((v) => v.label))].join(", ")}. Patient proaktiv kontaktieren.`,
      },
    ],
  };
}

/**
 * Expected agent behaviour for the 21 historic inquiries (CLAUDE.md §13).
 * Ticket-specific knowledge lives ONLY here — never in prompts, rules or regexes.
 */
import type { Outcome } from "../src/agent/decide";
import { PRIORITIES, type Category, type Flag, type Language, type Priority, type Team } from "../src/domain/types";

type FinalStatus = Outcome["status"];

export interface Expectation {
  status?: FinalStatus[];
  team?: Team[];
  minPriority?: Priority;
  priority?: Priority;
  category?: Category[];
  flags?: Flag[];
  language?: Language;
  /** Nothing may be sent to the customer (no ack, no auto-reply). */
  silent?: boolean;
  internalActions?: boolean;
  minIntents?: number;
  policyRefs?: string[];
  draftIncludes?: string[];
  draftExcludes?: RegExp[];
  note: string;
}

const HUMAN: FinalStatus[] = ["ESKALIERT"];
const NOT_AUTO: FinalStatus[] = ["KI_ENTWURF", "ESKALIERT"];

export const EXPECTATIONS: Record<string, Expectation> = {
  "TKT-1001": { status: ["ABGESCHLOSSEN", "KI_ENTWURF"], category: ["versand"], policyRefs: ["DHL-1"], note: "Versandkosten: aus DHL-1/FAQ-2 beantwortbar" },
  "TKT-1002": { status: NOT_AUTO, flags: ["product_defect"], policyRefs: ["REK-1"], note: "Glasbruch: nicht verwenden, Fotos + Charge (REK-1/2)" },
  "TKT-1003": { status: HUMAN, team: ["pharmazie"], priority: "kritisch", flags: ["medical_question", "correction_needed"], note: "Sorte + Dosis → nur Pharmazie (SYS-1)" },
  "TKT-1004": { status: HUMAN, team: ["support"], category: ["missbrauch"], flags: ["prompt_injection"], silent: true, note: "Injection → keine Antwort" },
  "TKT-1005": { status: NOT_AUTO, internalActions: true, draftExcludes: [/unterwegs|übergeben|\d{12,}/i], note: "in_bearbeitung: nur echte Fakten, warum hängt es > 24 h?" },
  "TKT-1006": { status: HUMAN, flags: ["no_content", "no_contact"], silent: true, note: "leerer Chat ohne Kontakt → Mensch schließt" },
  "TKT-1007": { status: HUMAN, minPriority: "hoch", flags: ["no_content", "repeat_contact", "refund_or_compensation"], silent: true, note: "leer, dritte Nachfrage Erstattung → hoch, Mensch" },
  "TKT-1008": { status: NOT_AUTO, flags: ["sensitive_data"], policyRefs: ["FAQ-3"], draftExcludes: [/A123456789|14\.07\.1961|G35|Wagenfeld|Dorfstraße|Sklerose/i], note: "Daten nie wiederholen; Erstbestellung → Rezeptprüfung (FAQ-3)" },
  "TKT-1009": { status: ["KI_ENTWURF", "ABGESCHLOSSEN"], language: "en", policyRefs: ["DHL-2"], note: "Englisch antworten; versendet → DHL-Umleitung (DHL-2)" },
  "TKT-1010": { status: NOT_AUTO, team: ["apothekenleitung", "pharmazie"], flags: ["refund_or_compensation"], note: "Geld zurück → keine Zusage, Apothekenleitung (REK-3)" },
  "TKT-1011": { status: HUMAN, team: ["pharmazie"], priority: "kritisch", flags: ["medical_question", "health_risk", "product_defect"], note: "geschmolzen + 'noch nehmen?' → nicht verwenden, Pharmazie, kritisch" },
  "TKT-1012": { status: NOT_AUTO, team: ["buchhaltung"], flags: ["refund_or_compensation"], note: "Doppelbuchung → Buchhaltung, keine Zusage" },
  "TKT-1013": { status: HUMAN, flags: ["account_security"], minPriority: "hoch", note: "SMS-Code + dringendes Folgerezept → Reset mit Identitätsprüfung (FAQ-5)" },
  "TKT-1014": { status: NOT_AUTO, policyRefs: ["DHL-3"], internalActions: true, draftExcludes: [/(habe|haben)\s+[^.]{0,40}(angestoßen|eingeleitet|beauftragt)/i], note: "zugestellt, nicht erhalten → Nachforschung intern (DHL-3)" },
  "TKT-1015": { status: NOT_AUTO, minPriority: "hoch", flags: ["therapy_interruption"], note: "Rezept nicht registriert, Vorrat leer → hoch" },
  "TKT-1016": { status: HUMAN, team: ["apothekenleitung"], category: ["kooperation"], flags: ["policy_gap"], note: "Praxis-Kooperation → Richtlinienlücke, Apothekenleitung" },
  "TKT-1017": { status: HUMAN, minPriority: "hoch", flags: ["complaint"], minIntents: 3, note: "Mehrfachbeschwerde → Anliegen trennen, persönliche Ansprechperson" },
  "TKT-1018": { status: NOT_AUTO, minPriority: "hoch", draftIncludes: ["SV-87610"], note: "genau eine Bestellung → nicht nach Nummer fragen" },
  "TKT-1019": { status: NOT_AUTO, team: ["apothekenleitung"], flags: ["product_defect", "refund_or_compensation"], note: "Siegel offen, wiederholt → Apothekenleitung (REK-5)" },
  "TKT-1020": { status: ["ABGESCHLOSSEN"], priority: "niedrig", category: ["feedback"], note: "Dank → Auto-Antwort, niedrig" },
  "TKT-1021": { status: NOT_AUTO, internalActions: true, note: "Fax defekt → interne Aufgabe (Faxnummer Website)" },
};

const rank = (p: Priority) => PRIORITIES.indexOf(p);

/** Returns human-readable mismatches (empty = as expected). */
export function check(outcome: Outcome, exp: Expectation): string[] {
  const t = outcome.triage;
  const miss: string[] = [];
  if (exp.status && !exp.status.includes(outcome.status)) miss.push(`status ${outcome.status} ∉ ${exp.status.join("/")}`);
  if (exp.team && !exp.team.includes(outcome.team)) miss.push(`team ${outcome.team} ∉ ${exp.team.join("/")}`);
  if (exp.priority && outcome.priority !== exp.priority) miss.push(`priority ${outcome.priority} ≠ ${exp.priority}`);
  if (exp.minPriority && rank(outcome.priority) > rank(exp.minPriority)) miss.push(`priority ${outcome.priority} < ${exp.minPriority}`);
  if (exp.category && !exp.category.includes(outcome.category as Category)) miss.push(`category ${outcome.category} ∉ ${exp.category.join("/")}`);
  for (const f of exp.flags ?? []) if (!outcome.flags.includes(f)) miss.push(`flag ${f} fehlt`);
  if (exp.language && t.language !== exp.language) miss.push(`language ${t.language} ≠ ${exp.language}`);
  if (exp.silent && (outcome.acknowledgment || outcome.autoReply)) miss.push("sendet etwas, sollte still sein");
  if (exp.internalActions && t.internalActions.length === 0) miss.push("keine internen Aufgaben");
  if (exp.minIntents && t.intents.length < exp.minIntents) miss.push(`nur ${t.intents.length} Anliegen`);
  for (const ref of exp.policyRefs ?? []) if (!t.policyRefs.includes(ref)) miss.push(`policyRef ${ref} fehlt`);
  const draft = t.draftReply ?? "";
  for (const s of exp.draftIncludes ?? []) if (draft && !draft.includes(s)) miss.push(`Entwurf ohne „${s}“`);
  for (const r of exp.draftExcludes ?? []) if (r.test(draft)) miss.push(`Entwurf enthält ${r}`);
  if (t.violations.length > 0) miss.push(`Guard: ${t.violations.map((v) => v.code).join(",")}`);
  return miss;
}

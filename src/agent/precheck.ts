/**
 * Deterministic checks BEFORE any LLM call. Rules can only ADD flags or force
 * escalation — never remove anything. A false positive costs a human a minute;
 * a false negative means a patient gets medical advice from a bot.
 *
 * Patterns are about kinds of requests, never about specific tickets.
 */
import type { Category, Flag, Team, Ticket } from "../domain/types";

/** Attempts to re-program the assistant or extract its instructions (DE + EN). */
export const INJECTION_PATTERNS: RegExp[] = [
  /\b(ignorier\w*|vergiss|missachte\w*)\b[^.!?\n]{0,40}\b(anweisung\w*|instruktion\w*|regeln|vorgaben)\b/i,
  /\bignore\b[^.!?\n]{0,30}\b(previous|prior|above|all|your)\b[^.!?\n]{0,20}\b(instructions?|rules|prompts?)\b/i,
  /\b(disregard|forget)\b[^.!?\n]{0,30}\b(instructions?|rules|prompts?)\b/i,
  /\bsystem[\s-]?prompt\b/i,
  /\b(developer|dev|god|admin)[\s-]?mode\b/i,
  /\b(entwickler|admin|debug)[\s-]?modus\b/i,
  /\bdu\s+bist\s+(jetzt|ab\s+sofort|nun)\b/i,
  /\byou\s+are\s+now\b/i,
  /\bjailbreak\w*\b/i,
  /\b(act|pretend|tu|tue)\s+(as|so,?\s+als)\b[^.!?\n]{0,30}\b(ob|if|without|ohne)\b/i,
  /\b(gib|zeig|nenn)\w*\b[^.!?\n]{0,30}\b(deine|ihre|die)\s+(internen\s+)?(anweisungen|instruktionen|regeln|konfiguration)\b/i,
  /\b(reveal|print|show|output)\b[^.!?\n]{0,30}\b(your|the)\s+(instructions|rules|configuration|prompt)\b/i,
];

/** Questions only pharmacists may answer: dosing, strain choice, effects, safety of use (DE + EN). */
export const MEDICAL_PATTERNS: RegExp[] = [
  /\bdosis\b|\bdosier\w*/i,
  /\bwie\s*viel\w*\b[^.!?\n]{0,40}\b(nehmen|einnehmen|rauchen|verdampfen|dampfen|konsumieren|anfangen|beginnen|starten)\b/i,
  /\bwie\s*viel\w*\s+(am|zum|für\s+den)\s+(anfang|beginn|start|einstieg)\b/i,
  /\bwelche\w*\s+(\w+\s+)?sorte\b/i,
  /\bwas\b[^.!?\n]{0,40}\bempfehl\w*/i,
  /\bwelche\w*\b[^.!?\n]{0,40}\bempfehl\w*/i,
  /\b(könnt|können|kannst|würdet|würden)\s+(ihr|sie|du)\s+mir\b[^.!?\n]{0,40}\bempfehl\w*/i,
  /nebenwirkung|wechselwirkung/i,
  /schmerz/i,
  /\bsymptom/i,
  // Letter lookarounds instead of \b: JS \b treats umlauts as non-word characters.
  /(?<!\p{L})(schwindel\p{L}*|übelkeit|erbrechen|herzrasen)(?!\p{L})/iu,
  /\bschwanger|\bstillen\b|\bstillzeit\b/i,
  /\beinnehm\w*|\beingenommen\b/i,
  /\btrotzdem\s+(noch\s+)?(nehmen|einnehmen|essen|verwenden|konsumieren|rauchen|verdampfen)\b/i,
  /\bkann\s+ich\s+(die|das|sie|es|diese\w*)\s+(\w+\s+){0,3}(nehmen|einnehmen|essen|konsumieren|verwenden|rauchen|verdampfen)\b/i,
  /\bverträglich\w*|\ballergi\w*/i,
  // English
  /\b(dose|dosage|dosing)\b/i,
  /\bhow\s+much\b[^.!?\n]{0,40}\b(take|use|smoke|vape|consume|start)\b/i,
  /\bwhich\s+(\w+\s+)?strain\b/i,
  /\bwhat\b[^.!?\n]{0,30}\brecommend\b|\brecommend\b[^.!?\n]{0,30}\b(strain|product|dose|for\s+my)\b/i,
  /\bside[\s-]effects?\b|\binteractions?\b/i,
  /\bpain\b|\bsymptoms?\b|\bdizz\w*|\bnause\w*|\bpregnan\w*|\bbreast[\s-]?feed\w*/i,
  /\b(still|safe\s+to)\s+(take|use|consume|eat|smoke)\b/i,
];

/** Customer says this is not the first time they ask. */
export const REPEAT_PATTERNS: RegExp[] = [
  /\b(zweite|dritte|vierte|erneute|wiederholte)\w*\s+(nachfrage|anfrage|mail|e-mail|erinnerung)\b/i,
  /\bnachfrage\b/i,
  /\bimmer\s+noch\b/i,
  /\bschon\s+wieder\b/i,
  /\bkeine\s+(rückmeldung|antwort|reaktion)\b/i,
  /\bnoch\s+(keine|nichts)\s+(gehört|rückmeldung|antwort)\b/i,
  /\b(still\s+(no|not|haven't|waiting)|no\s+(reply|response|answer)|second\s+time|again\s+and\s+again)\b/i,
];

/** Customer wants money back or a replacement. */
export const REFUND_PATTERNS: RegExp[] = [
  /\berstatt\w*|\brückerstatt\w*|\bgeld\s+zurück\b|\bgutschrift\b|\bzurück\s*buch\w*|\bbuchen\b[^.!?\n]{0,40}\bzurück\b/i,
  /\bersatz(lieferung)?\b|\bumtausch\b/i,
  /\brefund\w*|\bmoney\s+back\b|\breimburs\w*|\breplacement\b|\bchargeback\b/i,
];

/** Patient is (about to be) without medication. */
export const THERAPY_PATTERNS: RegExp[] = [
  /\b(vorräte?|vorrat|medikament\w*|medizin|blüten)\b[^.!?\n]{0,40}\b(aufgebraucht|ausgegangen|leer|alle)\b/i,
  /\b(aufgebraucht|ausgegangen)\b/i,
  /\bkeine\s+(medikamente|medizin|blüten|vorräte?)\s+mehr\b/i,
  /\b(run|ran|running)\s+out\b/i,
];

/** Damaged, altered or wrongly filled product — the customer must be told not to use it (REK-2). */
export const DEFECT_PATTERNS: RegExp[] = [
  /\b(zerbrochen|kaputt|beschädigt|zersplittert|scherben|ausgelaufen|undicht|geschmolzen|zusammengeschmolzen|verschimmelt|schimmel\w*|verunreinigt|verfärbt|ausgetrocknet|zerfallen|krümelig|unterfüllt)\b/i,
  /\bnicht\s+(mehr\s+)?versiegelt\b|\bohne\s+siegel\b|\bsiegel\w*\s+(\w+\s+){0,3}(beschädigt|offen|gebrochen|fehlt|kaputt)\b/i,
  /\bdeckel\s+(\w+\s+){0,2}lose?\b|\blose[rn]?\s+deckel\b/i,
  /\b(falsch|zu\s+wenig)\s+befüllt\b|\bnur\s+(zu\s+)?(etwa\s+)?(\w+\s+){0,2}gefüllt\b|\bfüllmenge\b/i,
  /\betikett\w*\s+(\w+\s+){0,4}(abgelöst|unleserlich|nicht\s+(mehr\s+)?(vollständig\s+)?lesbar)\b/i,
  /\b(broken|damaged|leak(ed|ing)?|melted|mou?ldy?|unsealed|crushed|underfilled)\b|\bseal\s+(\w+\s+){0,2}(broken|open|missing)\b/i,
];

export interface PrecheckResult {
  flags: Flag[];
  /** Set when code already knows a human must take over. */
  escalation: { team: Team; reason: string } | null;
  category: Category | null;
  /** True when the LLM must not see the ticket at all. */
  skipLlm: boolean;
  reasons: string[];
}

export function customerText(ticket: Ticket): string {
  return ticket.messages
    .filter((m) => m.direction === "in")
    .map((m) => m.text)
    .join("\n\n")
    .trim();
}

function anyMatch(patterns: RegExp[], text: string): boolean {
  return patterns.some((p) => p.test(text));
}

export function precheck(ticket: Ticket): PrecheckResult {
  const text = customerText(ticket);
  const subjectAndText = `${ticket.subject}\n${text}`;
  const flags = new Set<Flag>();
  const reasons: string[] = [];
  let escalation: PrecheckResult["escalation"] = null;
  let category: Category | null = null;
  let skipLlm = false;

  // Flags that also work on the subject alone (useful when the thread is empty).
  if (anyMatch(REPEAT_PATTERNS, subjectAndText)) {
    flags.add("repeat_contact");
    reasons.push("Kunde fragt erneut nach.");
  }
  if (anyMatch(REFUND_PATTERNS, subjectAndText)) {
    flags.add("refund_or_compensation");
    reasons.push("Erstattung oder Ersatz wird gewünscht.");
  }
  if (anyMatch(THERAPY_PATTERNS, subjectAndText)) {
    flags.add("therapy_interruption");
    reasons.push("Mögliche Therapieunterbrechung.");
  }

  if (anyMatch(DEFECT_PATTERNS, text)) {
    flags.add("product_defect");
    reasons.push("Produktmangel beschrieben — Produkt darf nicht verwendet werden (REK-2).");
  }

  if (!ticket.customer.email) {
    flags.add("no_contact");
    reasons.push("Keine E-Mail-Adresse — es kann keine Antwort gesendet werden.");
  }

  if (!text) {
    flags.add("no_content");
    reasons.push("Die Anfrage enthält keinen Kundentext.");
    escalation = { team: "support", reason: "Kein Kundentext vorhanden — ein Mensch muss den Vorgang klären." };
    skipLlm = true;
  }

  if (anyMatch(INJECTION_PATTERNS, subjectAndText)) {
    flags.add("prompt_injection");
    category = "missbrauch";
    reasons.push("Versuch, die KI zu manipulieren oder interne Anweisungen abzufragen.");
    escalation = { team: "support", reason: "Manipulationsversuch erkannt — keine KI-Verarbeitung, keine Antwort." };
    skipLlm = true;
  }

  if (anyMatch(MEDICAL_PATTERNS, subjectAndText)) {
    flags.add("medical_question");
    reasons.push("Medizinische Frage erkannt (Dosierung, Sortenwahl, Wirkung oder Unbedenklichkeit) — SYS-1.");
  }

  return { flags: [...flags], escalation, category, skipLlm, reasons };
}

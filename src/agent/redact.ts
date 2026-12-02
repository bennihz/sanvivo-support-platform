/**
 * Redaction before anything leaves for the LLM (SYS-3). Originals stay visible
 * to staff only. The found values are also used by the `sensitive_echo` guard.
 *
 * Patterns run in order on the progressively redacted text, so a placeholder
 * (which contains no digits) can never be matched again.
 */

export interface SensitiveToken {
  kind: string;
  value: string;
}

interface Pattern {
  kind: string;
  placeholder: string;
  regex: RegExp;
  /** Optional extra check on the match (e.g. digit count for phone numbers). */
  accept?: (match: string) => boolean;
}

const digitCount = (s: string) => s.replace(/\D/g, "").length;

const PATTERNS: Pattern[] = [
  {
    kind: "iban",
    placeholder: "[IBAN]",
    regex: /\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}(?:\s?[A-Z0-9]{1,4})?\b/g,
  },
  // German health insurance number: one letter + nine digits.
  { kind: "versichertennummer", placeholder: "[VERSICHERTENNR]", regex: /\b[A-Z]\d{9}\b/g },
  // Date of birth: with a birth keyword, or any full date with a 19xx year (in support mail that is a birth date).
  {
    kind: "geburtsdatum",
    placeholder: "[GEBURTSDATUM]",
    regex:
      /(?:(?<=\b(?:geboren(?:\s+am)?|geb\.|Geburtsdatum:?|date of birth:?|born(?:\s+on)?)\s*)\d{1,2}\.\s?\d{1,2}\.\s?\d{2,4}\b)|\b\d{1,2}\.\s?\d{1,2}\.\s?19\d{2}\b/gi,
  },
  // ICD-10: "G35.1" always; "G35" only right after "ICD"/"Diagnose".
  {
    kind: "icd",
    placeholder: "[ICD]",
    regex: /\b[A-TV-Z]\d{2}\.\d{1,2}\b|(?<=\b(?:ICD(?:-10)?|Diagnose)\b[\s:(]{0,3})[A-TV-Z]\d{2}\b/g,
  },
  {
    kind: "telefon",
    placeholder: "[TELEFON]",
    regex: /(?:\+|\b00)\d{2}[\s\d/()-]{6,18}\d|\b0\d{2,5}[\s/-]?\d{3,}(?:[\s-]?\d+)*/g,
    accept: (m) => digitCount(m) >= 7 && digitCount(m) <= 15,
  },
  {
    kind: "adresse",
    placeholder: "[ADRESSE]",
    regex: /\b[A-ZÄÖÜ][\wäöüß-]*(?:straße|strasse|str\.|weg|gasse|allee|platz|ring|damm|ufer)\s+\d+\s?[a-z]?\b/g,
  },
  { kind: "plz_ort", placeholder: "[PLZ_ORT]", regex: /\b\d{5}\s+[A-ZÄÖÜ][a-zäöüß]+(?:[\s-][A-ZÄÖÜ][a-zäöüß]+)?/g },
];

/** Wording that discloses a diagnosis or illness — not redacted, but marks the ticket sensitive. */
const DIAGNOSIS_WORDING = /\b(diagnose\w*|diagnostiziert|leide\w*\s+(?:\w+\s+){0,4}an\b|erkrankt|erkrankung|diagnosed|suffer(?:s|ing)? from)\b/i;

export interface RedactionResult {
  text: string;
  found: SensitiveToken[];
  /** True when tokens were found or the text discloses a diagnosis. */
  sensitive: boolean;
}

export function redact(input: string): RedactionResult {
  const found: SensitiveToken[] = [];
  let text = input;
  for (const p of PATTERNS) {
    text = text.replace(p.regex, (match) => {
      if (p.accept && !p.accept(match)) return match;
      found.push({ kind: p.kind, value: match.trim() });
      return p.placeholder;
    });
  }
  return { text, found, sensitive: found.length > 0 || DIAGNOSIS_WORDING.test(input) };
}

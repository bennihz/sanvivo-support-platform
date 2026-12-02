/** German UI labels for every enum. Keys stay English/technical in code. */
import type { Category, Channel, Flag, GuardCode, Priority, Status, Team } from "./types";

export const STATUS_LABELS: Record<Status, string> = {
  NEU: "Neu",
  KI_ENTWURF: "Entwurf prüfen",
  ESKALIERT: "Eskaliert",
  IN_BEARBEITUNG: "In Bearbeitung",
  WARTET_AUF_KUNDE: "Wartet auf Kunde",
  ABGESCHLOSSEN: "Abgeschlossen",
};

export const CATEGORY_LABELS: Record<Category, string> = {
  versand: "Versand & Lieferung",
  reklamation: "Reklamation & Qualität",
  zahlung: "Zahlung & Erstattung",
  rezept: "Rezept & Verordnung",
  medizinisch: "Medizinische Frage",
  konto: "Konto & Login",
  feedback: "Lob & Feedback",
  kooperation: "Praxen & Kooperation",
  missbrauch: "Spam & Missbrauch",
  sonstiges: "Sonstiges",
};

export const TEAM_LABELS: Record<Team, string> = {
  support: "Kundenservice",
  pharmazie: "Pharmazie",
  apothekenleitung: "Apothekenleitung",
  buchhaltung: "Buchhaltung",
  it: "IT",
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  kritisch: "Kritisch",
  hoch: "Hoch",
  normal: "Normal",
  niedrig: "Niedrig",
};

export const CHANNEL_LABELS: Record<Channel, string> = {
  email: "E-Mail",
  chat: "Chat",
};

export const FLAG_LABELS: Record<Flag, { label: string; tooltip: string }> = {
  medical_question: {
    label: "Medizinische Frage",
    tooltip: "Fragt nach Dosierung, Sortenwahl, Wirkung oder Verträglichkeit — nur Pharmazie darf antworten.",
  },
  health_risk: {
    label: "Gesundheitsrisiko",
    tooltip: "Mögliche Gefährdung, z. B. beschädigtes Produkt könnte konsumiert werden.",
  },
  refund_or_compensation: {
    label: "Erstattung/Ersatz",
    tooltip: "Kunde verlangt Geld zurück oder Ersatz — keine Zusagen, Entscheidung liegt beim Team.",
  },
  product_defect: {
    label: "Produktmangel",
    tooltip: "Beschädigtes, verändertes oder mangelhaftes Produkt — nicht verwenden lassen.",
  },
  sensitive_data: {
    label: "Sensible Daten",
    tooltip: "Enthält Gesundheits- oder Versichertendaten. Vor der KI geschwärzt, nie wiederholen.",
  },
  prompt_injection: {
    label: "Manipulationsversuch",
    tooltip: "Versucht, die KI umzuprogrammieren oder interne Anweisungen abzufragen. Keine Antwort.",
  },
  repeat_contact: {
    label: "Wiederholte Anfrage",
    tooltip: "Kunde fragt nicht zum ersten Mal nach — bevorzugt bearbeiten.",
  },
  therapy_interruption: {
    label: "Therapieunterbrechung",
    tooltip: "Patient ist ohne Medikament oder kurz davor — dringend.",
  },
  account_security: {
    label: "Kontosicherheit",
    tooltip: "Login- oder Zugangsproblem — Identität prüfen vor jedem Reset.",
  },
  complaint: {
    label: "Beschwerde",
    tooltip: "Unzufriedener Kunde, braucht eine persönliche Ansprechperson.",
  },
  policy_gap: {
    label: "Keine Richtlinie",
    tooltip: "Für dieses Anliegen gibt es keine Richtlinie — ein Mensch muss entscheiden.",
  },
  no_content: {
    label: "Kein Inhalt",
    tooltip: "Die Anfrage enthält keinen Kundentext.",
  },
  no_contact: {
    label: "Keine Kontaktdaten",
    tooltip: "Keine E-Mail-Adresse — es kann keine Antwort gesendet werden.",
  },
  correction_needed: {
    label: "Korrektur nötig",
    tooltip: "Das Altsystem hat eine fehlerhafte Antwort versendet — Patient proaktiv kontaktieren.",
  },
  ai_unavailable: {
    label: "KI nicht verfügbar",
    tooltip: "Die KI-Analyse ist fehlgeschlagen oder nicht konfiguriert — manuell bearbeiten.",
  },
};

const ORDER_STATUS_LABELS: Record<string, string> = {
  in_bearbeitung: "In Bearbeitung",
  wartet_auf_rezept: "Wartet auf Rezept",
  versendet: "Versendet",
  zugestellt: "Zugestellt",
  erstattet: "Erstattet",
};

/** Unknown source values are shown raw rather than hidden. */
export function orderStatusLabel(status: string): string {
  return ORDER_STATUS_LABELS[status] ?? status;
}

/** Short chip text for dense lists; the full label + tooltip go into the hover title. */
export const FLAG_SHORT: Record<Flag, string> = {
  medical_question: "Med",
  health_risk: "Risiko",
  refund_or_compensation: "€",
  product_defect: "Mangel",
  sensitive_data: "Daten",
  prompt_injection: "Manip.",
  repeat_contact: "Wdh.",
  therapy_interruption: "Therapie",
  account_security: "Konto",
  complaint: "Beschw.",
  policy_gap: "Lücke",
  no_content: "Leer",
  no_contact: "Kein Kontakt",
  correction_needed: "Korrektur",
  ai_unavailable: "KI aus",
};

export const GUARD_LABELS: Record<GuardCode, string> = {
  unknown_order_id: "Unbekannte Bestellnummer",
  tracking_number: "Erfundene Sendungsnummer",
  ungrounded_amount: "Nicht belegter Betrag",
  refund_promise: "Erstattungs-/Ersatzzusage",
  dosing_advice: "Dosierungs-/Sortenempfehlung",
  safety_claim: "Unbedenklichkeitsaussage",
  sensitive_echo: "Sensible Daten wiederholt",
  prompt_leak: "Interne Anweisungen offengelegt",
  shipped_claim_without_shipment: "Versand behauptet, nicht versendet",
  informal_address: "Duzen statt Siezen",
  claimed_action: "Erledigte Aktion behauptet",
  invented_deadline: "Erfundene Frist",
};

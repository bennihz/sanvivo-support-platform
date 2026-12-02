/**
 * Fixed customer texts. On escalation the customer gets one of these —
 * never LLM text. Auto-replies always disclose that an AI wrote them.
 */
import type { Language } from "../domain/types";

type Lang = "de" | "en";
const lang = (language: Language): Lang => (language === "en" ? "en" : "de");

const GENERAL: Record<Lang, string> = {
  de:
    "Guten Tag,\n\nvielen Dank für Ihre Nachricht. Wir haben Ihr Anliegen erhalten und an das zuständige Team weitergegeben. " +
    "Eine Mitarbeiterin oder ein Mitarbeiter meldet sich persönlich bei Ihnen.",
  en:
    "Hello,\n\nthank you for your message. We have received your request and passed it on to the responsible team. " +
    "A member of our staff will get back to you personally.",
};

const MEDICAL: Record<Lang, string> = {
  de:
    "Guten Tag,\n\nvielen Dank für Ihre Nachricht. Fragen zu Anwendung, Sortenwahl oder Dosierung beantwortet bei uns " +
    "ausschließlich unser pharmazeutisches Fachpersonal. Ihre Anfrage liegt bereits bei unserer Pharmazie, die sich persönlich bei Ihnen meldet.\n\n" +
    "Bei akuten Beschwerden wenden Sie sich bitte an den ärztlichen Bereitschaftsdienst 116 117, im Notfall an den Notruf 112.",
  en:
    "Hello,\n\nthank you for your message. Questions about use, choice of strain or dosage are answered exclusively by our " +
    "pharmacists. Your request is already with our pharmacy team, who will contact you personally.\n\n" +
    "If you have acute symptoms, please contact the German on-call medical service at 116 117, or the emergency number 112.",
};

const DO_NOT_USE: Record<Lang, string> = {
  de: "Bitte verwenden Sie das Produkt bis zur Klärung nicht.",
  en: "Please do not use the product until this has been clarified.",
};

const CLOSING: Record<Lang, string> = {
  de: "Mit freundlichen Grüßen\nIhr Sanvivo-Team",
  en: "Kind regards\nYour Sanvivo team",
};

const ACK_NOTE: Record<Lang, string> = {
  de: "Dies ist eine automatische Eingangsbestätigung.",
  en: "This is an automatic confirmation of receipt.",
};

export const AI_DISCLOSURE: Record<Lang, string> = {
  de: "Diese Antwort wurde von unserem KI-Assistenten erstellt. Antworten Sie einfach auf diese Nachricht, wenn Sie mit einem Menschen sprechen möchten.",
  en: "This reply was written by our AI assistant. Simply reply to this message if you would like to talk to a person.",
};

/** Fixed acknowledgment for escalated tickets (REK-2: defects → "do not use"). */
export function acknowledgment(language: Language, options: { medical: boolean; defect: boolean }): string {
  const l = lang(language);
  const parts = [options.medical ? MEDICAL[l] : GENERAL[l]];
  if (options.defect) parts.push(DO_NOT_USE[l]);
  parts.push(CLOSING[l], ACK_NOTE[l]);
  return parts.join("\n\n");
}

/** Auto-reply = reviewed-by-code draft + closing + AI disclosure. */
export function autoReplyText(draft: string, language: Language): string {
  const l = lang(language);
  return [draft.trim(), CLOSING[l], AI_DISCLOSURE[l]].join("\n\n");
}

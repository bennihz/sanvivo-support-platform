/**
 * Staff replies are signed with the real name — customers ask for a named contact.
 */
import type { Language, Staff } from "./types";

export function signature(staff: Staff, language: Language): string {
  const greeting = language === "en" ? "Kind regards" : "Mit freundlichen Grüßen";
  const lines = [greeting, staff.name];
  if (staff.title) lines.push(staff.title);
  lines.push("Sanvivo Versandapotheke");
  return lines.join("\n");
}

export function signReply(text: string, staff: Staff, language: Language): string {
  return `${text.trim()}\n\n${signature(staff, language)}`;
}

/**
 * Full-text search: case-insensitive AND over all whitespace-separated terms.
 *
 * German umlauts are matched both ways: the haystack is indexed transliterated
 * ("Söllner" → "soellner") AND stripped ("Söllner" → "sollner"), so "soellner",
 * "sollner" and "söllner" all find her, and "ozdemir" finds "Özdemir".
 */
import type { Ticket } from "./types";

/** ä→ae, ö→oe, ü→ue, ß→ss, other diacritics removed, lowercase. */
export function transliterate(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

/** All diacritics removed (ö→o), lowercase. */
function stripDiacritics(text: string): string {
  return text.toLowerCase().replace(/ß/g, "ss").normalize("NFD").replace(/[̀-ͯ]/g, "");
}

export function searchTerms(query: string): string[] {
  return transliterate(query).split(/\s+/).filter(Boolean);
}

function haystack(ticket: Ticket): string {
  const parts: (string | null)[] = [
    ticket.id,
    ticket.subject,
    ticket.customer.name,
    ticket.customer.email,
    ...ticket.messages.map((m) => m.text),
    ...ticket.legacyReplies.map((r) => r.text),
    ...ticket.notes.map((n) => n.text),
    ...ticket.orders.flatMap((o) => [o.orderId, ...o.items]),
  ];
  const raw = parts.filter((p): p is string => Boolean(p)).join("\n");
  return `${transliterate(raw)}\n${stripDiacritics(raw)}`;
}

export function matchesQuery(ticket: Ticket, query: string): boolean {
  const terms = searchTerms(query);
  if (terms.length === 0) return true;
  const text = haystack(ticket);
  return terms.every((term) => text.includes(term));
}

export function searchTickets(tickets: Ticket[], query: string): Ticket[] {
  return tickets.filter((t) => matchesQuery(t, query));
}

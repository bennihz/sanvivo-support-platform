/**
 * Import of data/inquiries.json into our Ticket model (CLAUDE.md §5). Pure — no I/O.
 *
 * - Thread entries from the customer become messages.
 * - Entries from "agent" are replies the OLD bot already sent → legacyReplies,
 *   checked by the guards (§9): violations → correction_needed + priority floor.
 * - Source timestamps have no offset → Europe/Berlin.
 * - receivedAt = earliest of received_at and the first customer message.
 */
import { z } from "zod";
import { auditLegacyReplies } from "../agent/guards";
import { berlinLocalToIso, formatDateTime } from "../domain/clock";
import type { AuditEvent, Channel, Customer, Message, Order, Ticket } from "../domain/types";

const nullableText = z.string().nullable().optional();

const SourceOrder = z.object({
  order_id: z.string(),
  date: z.string(),
  items: z.array(z.string()).default([]),
  total_eur: z.number(),
  status: z.string(),
});

const SourceEntry = z.object({
  from: z.string(),
  author: nullableText,
  text: nullableText,
  at: z.string(),
});

const SourceInquiry = z.object({
  id: z.string(),
  channel: z.enum(["email", "chat"]),
  received_at: z.string(),
  subject: nullableText,
  customer: z.object({
    name: nullableText,
    email: nullableText,
    customer_since: nullableText,
    orders: z.array(SourceOrder).default([]),
  }),
  thread: z.array(SourceEntry).default([]),
});

export const SourceFile = z.array(SourceInquiry);
export type SourceInquiry = z.infer<typeof SourceInquiry>;

/** Trimmed string or null — empty strings count as missing. */
function clean(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function toOrder(o: z.infer<typeof SourceOrder>): Order {
  return { orderId: o.order_id, date: o.date, items: o.items, totalEur: o.total_eur, status: o.status };
}

export function toTicket(src: SourceInquiry, importedAt: string): Ticket {
  const messages: Message[] = [];
  const legacyReplies: Ticket["legacyReplies"] = [];

  for (const entry of src.thread) {
    const text = entry.text?.trim();
    if (!text) continue; // an entry without text is not a message
    const at = berlinLocalToIso(entry.at);
    if (entry.from === "customer") {
      messages.push({
        id: `${src.id}-m${messages.length + 1}`,
        direction: "in",
        authorType: "customer",
        author: clean(entry.author),
        text,
        at,
      });
    } else {
      legacyReplies.push({ text, at, author: clean(entry.author), violations: [] });
    }
  }
  messages.sort((a, b) => a.at.localeCompare(b.at));
  legacyReplies.sort((a, b) => a.at.localeCompare(b.at));

  const audit: AuditEvent[] = [
    { at: importedAt, actor: "System", action: "Ticket importiert", detail: "Quelle: data/inquiries.json" },
  ];

  const sourceReceivedAt = berlinLocalToIso(src.received_at);
  const firstCustomerAt = messages[0]?.at ?? null;
  let receivedAt = sourceReceivedAt;
  if (firstCustomerAt && firstCustomerAt !== sourceReceivedAt) {
    const earlier = firstCustomerAt < sourceReceivedAt;
    if (earlier) receivedAt = firstCustomerAt;
    audit.push({
      at: importedAt,
      actor: "System",
      action: "Datenhinweis",
      detail: earlier
        ? `Eingangszeit laut Quelle (${formatDateTime(sourceReceivedAt)}) liegt nach der ersten Kundennachricht ` +
          `(${formatDateTime(firstCustomerAt)}). Eingang auf die erste Nachricht gesetzt.`
        : `Erste Kundennachricht (${formatDateTime(firstCustomerAt)}) liegt nach der Eingangszeit laut Quelle ` +
          `(${formatDateTime(sourceReceivedAt)}).`,
    });
  }

  const customer: Customer = {
    name: clean(src.customer.name),
    email: clean(src.customer.email),
    customerSince: clean(src.customer.customer_since),
  };

  const ticket: Ticket = {
    id: src.id,
    channel: src.channel,
    subject: clean(src.subject) ?? "(ohne Betreff)",
    receivedAt,
    customer,
    orders: src.customer.orders.map(toOrder),
    messages,
    legacyReplies,
    status: "NEU",
    category: null,
    priority: "normal",
    team: null,
    assignee: null,
    flags: [],
    triage: null,
    notes: [],
    audit,
    updatedAt: importedAt,
  };
  return auditLegacyReplies(ticket, importedAt);
}

/** Validates the source file and converts every inquiry. Throws on malformed input. */
export function seedTickets(raw: unknown, importedAt: string): Ticket[] {
  return SourceFile.parse(raw)
    .map((src) => toTicket(src, importedAt))
    .sort((a, b) => a.receivedAt.localeCompare(b.receivedAt));
}

// ---------------------------------------------------------------------------
// New inquiries (simulator)
// ---------------------------------------------------------------------------

export interface NewInquiry {
  channel: Channel;
  subject: string;
  text: string;
  email: string | null;
  name: string | null;
}

/** Known customer data for an email (case-insensitive), merged across all their tickets. */
export function findKnownCustomer(tickets: Ticket[], email: string | null): { customer: Customer; orders: Order[] } | null {
  const wanted = clean(email)?.toLowerCase();
  if (!wanted) return null;
  const matches = tickets.filter((t) => t.customer.email?.toLowerCase() === wanted);
  if (matches.length === 0) return null;

  const orders = new Map<string, Order>();
  for (const t of matches) for (const o of t.orders) orders.set(o.orderId, o);
  const first = matches[0];
  return {
    customer: {
      name: matches.find((t) => t.customer.name)?.customer.name ?? null,
      email: first.customer.email,
      customerSince: matches.find((t) => t.customer.customerSince)?.customer.customerSince ?? null,
    },
    orders: [...orders.values()].sort((a, b) => b.date.localeCompare(a.date)),
  };
}

/** Next free id: TKT-<highest number + 1>. */
export function nextTicketId(tickets: Ticket[]): string {
  const numbers = tickets.map((t) => Number(/(\d+)$/.exec(t.id)?.[1] ?? 0));
  return `TKT-${Math.max(1000, ...numbers) + 1}`;
}

export function buildNewTicket(input: NewInquiry, existing: Ticket[], at: string): Ticket {
  const id = nextTicketId(existing);
  const known = findKnownCustomer(existing, input.email);
  const text = input.text.trim();
  const name = clean(input.name) ?? known?.customer.name ?? null;

  return {
    id,
    channel: input.channel,
    subject: clean(input.subject) ?? "(ohne Betreff)",
    receivedAt: at,
    customer: {
      name,
      email: clean(input.email),
      customerSince: known?.customer.customerSince ?? null,
    },
    orders: known?.orders ?? [],
    messages: text
      ? [{ id: `${id}-m1`, direction: "in", authorType: "customer", author: name, text, at }]
      : [],
    legacyReplies: [],
    status: "NEU",
    category: null,
    priority: "normal",
    team: null,
    assignee: null,
    flags: [],
    triage: null,
    notes: [],
    audit: [
      {
        at,
        actor: "System",
        action: "Neue Anfrage",
        detail: known
          ? `Bekannte E-Mail-Adresse — ${known.orders.length} Bestellung(en) zugeordnet.`
          : "Unbekannte E-Mail-Adresse — keine Bestellungen zugeordnet.",
      },
    ],
    updatedAt: at,
  };
}

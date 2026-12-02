/**
 * Inbox queues, filtering, sorting and stats (CLAUDE.md §12). Pure.
 */
import { matchesQuery } from "./search";
import { slaState } from "./sla";
import { PRIORITIES, type Category, type Team, type Ticket } from "./types";

export const QUEUES = [
  { key: "todo", label: "Zu erledigen" },
  { key: "drafts", label: "Entwürfe prüfen" },
  { key: "escalated", label: "Eskaliert" },
  { key: "mine", label: "Meine" },
  { key: "waiting", label: "Wartet auf Kunde" },
  { key: "corrections", label: "Korrekturen" },
  { key: "ai_answered", label: "Von KI beantwortet" },
  { key: "all", label: "Alle" },
] as const;
export type QueueKey = (typeof QUEUES)[number]["key"];
export const QUEUE_KEYS = QUEUES.map((q) => q.key) as [QueueKey, ...QueueKey[]];

export function inQueue(ticket: Ticket, queue: QueueKey, staffId: string | null): boolean {
  const open = ticket.status !== "ABGESCHLOSSEN";
  switch (queue) {
    case "todo":
      return ["ESKALIERT", "KI_ENTWURF", "IN_BEARBEITUNG"].includes(ticket.status);
    case "drafts":
      return ticket.status === "KI_ENTWURF";
    case "escalated":
      return ticket.status === "ESKALIERT";
    case "mine":
      return open && staffId !== null && ticket.assignee === staffId;
    case "waiting":
      return ticket.status === "WARTET_AUF_KUNDE";
    case "corrections":
      return open && ticket.flags.includes("correction_needed");
    case "ai_answered":
      return ticket.status === "ABGESCHLOSSEN" && ticket.messages.some((m) => m.authorType === "ai");
    case "all":
      return true;
  }
}

export interface TicketFilter {
  q?: string;
  team?: Team;
  category?: Category;
}

/** Search + team + category (everything except the queue). */
export function applyFilter(tickets: Ticket[], filter: TicketFilter): Ticket[] {
  return tickets.filter(
    (t) =>
      (!filter.team || t.team === filter.team) &&
      (!filter.category || t.category === filter.category) &&
      (!filter.q || matchesQuery(t, filter.q)),
  );
}

export function queueCounts(tickets: Ticket[], staffId: string | null): Record<QueueKey, number> {
  const counts = Object.fromEntries(QUEUE_KEYS.map((k) => [k, 0])) as Record<QueueKey, number>;
  for (const t of tickets) for (const k of QUEUE_KEYS) if (inQueue(t, k, staffId)) counts[k]++;
  return counts;
}

/** Most urgent first, then oldest first. */
export function sortTickets(tickets: Ticket[]): Ticket[] {
  return [...tickets].sort(
    (a, b) => PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority) || a.receivedAt.localeCompare(b.receivedAt),
  );
}

export interface InboxStats {
  open: number;
  unprocessed: number; // NEU — the agent has not looked at them yet
  overdue: number;
  urgent: number; // kritisch or hoch, still open
  waiting: number;
}

export function inboxStats(tickets: Ticket[], now: Date): InboxStats {
  const open = tickets.filter((t) => t.status !== "ABGESCHLOSSEN");
  return {
    open: open.length,
    unprocessed: tickets.filter((t) => t.status === "NEU").length,
    overdue: open.filter((t) => slaState(t, now).overdue).length,
    urgent: open.filter((t) => t.priority === "kritisch" || t.priority === "hoch").length,
    waiting: tickets.filter((t) => t.status === "WARTET_AUF_KUNDE").length,
  };
}

/** One inbox row — what the list needs, nothing more. */
export interface TicketRow {
  id: string;
  subject: string;
  channel: Ticket["channel"];
  category: Ticket["category"];
  priority: Ticket["priority"];
  status: Ticket["status"];
  team: Ticket["team"];
  assignee: string | null;
  customerName: string | null;
  customerEmail: string | null;
  receivedAt: string;
  overdue: boolean;
  flags: Ticket["flags"];
}

export function toRow(t: Ticket, now: Date): TicketRow {
  return {
    id: t.id,
    subject: t.subject,
    channel: t.channel,
    category: t.category,
    priority: t.priority,
    status: t.status,
    team: t.team,
    assignee: t.assignee,
    customerName: t.customer.name,
    customerEmail: t.customer.email,
    receivedAt: t.receivedAt,
    overdue: slaState(t, now).overdue,
    flags: t.flags,
  };
}

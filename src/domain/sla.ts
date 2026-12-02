/**
 * First-response SLA per priority. Only a real answer counts as a response —
 * from staff or a reviewed/auto AI reply. Template acknowledgments do not.
 */
import type { Priority, Ticket } from "./types";

export const SLA_HOURS: Record<Priority, number> = { kritisch: 1, hoch: 4, normal: 24, niedrig: 72 };

export function firstResponseAt(ticket: Ticket): string | null {
  const reply = ticket.messages.find((m) => m.direction === "out" && (m.authorType === "staff" || m.authorType === "ai"));
  return reply?.at ?? null;
}

export interface SlaState {
  dueAt: string;
  respondedAt: string | null;
  /** No first response yet, ticket still open, and the deadline has passed. */
  overdue: boolean;
}

export function slaState(ticket: Ticket, now: Date): SlaState {
  const dueMs = Date.parse(ticket.receivedAt) + SLA_HOURS[ticket.priority] * 3_600_000;
  const respondedAt = firstResponseAt(ticket);
  const open = ticket.status !== "ABGESCHLOSSEN";
  return {
    dueAt: new Date(dueMs).toISOString(),
    respondedAt,
    overdue: open && respondedAt === null && now.getTime() > dueMs,
  };
}

/** Compact German age: "12 Min", "5 Std", "3 T". */
export function formatAge(fromIso: string, now: Date): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - Date.parse(fromIso)) / 60_000));
  if (minutes < 60) return `${minutes} Min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} Std`;
  return `${Math.floor(hours / 24)} T`;
}

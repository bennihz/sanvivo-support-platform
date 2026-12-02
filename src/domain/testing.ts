/** Test helpers (used only by *.test.ts). */
import type { Ticket } from "./types";

export function makeTicket(overrides: Partial<Ticket> = {}): Ticket {
  return {
    id: "TKT-9999",
    channel: "email",
    subject: "Testanfrage",
    receivedAt: "2026-03-08T10:00:00.000Z",
    customer: { name: "Erika Mustermann", email: "erika@example.org", customerSince: "2025-01-01" },
    orders: [],
    messages: [
      { id: "m1", direction: "in", authorType: "customer", author: "Erika Mustermann", text: "Hallo", at: "2026-03-08T10:00:00.000Z" },
    ],
    legacyReplies: [],
    status: "NEU",
    category: null,
    priority: "normal",
    team: null,
    assignee: null,
    flags: [],
    triage: null,
    notes: [],
    audit: [],
    updatedAt: "2026-03-08T10:00:00.000Z",
    ...overrides,
  };
}

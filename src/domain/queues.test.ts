import { describe, expect, it } from "vitest";
import { applyFilter, inboxStats, inQueue, queueCounts, sortTickets } from "./queues";
import { signReply } from "./reply";
import { formatAge, slaState } from "./sla";
import { findStaff } from "./staff";
import { blockedActions } from "./status";
import { makeTicket } from "./testing";

const now = new Date("2026-03-09T08:00:00.000Z");

describe("queues", () => {
  const escalated = makeTicket({ id: "A", status: "ESKALIERT", team: "pharmazie" });
  const draft = makeTicket({ id: "B", status: "KI_ENTWURF" });
  const mine = makeTicket({ id: "C", status: "IN_BEARBEITUNG", assignee: "lena" });
  const waiting = makeTicket({ id: "D", status: "WARTET_AUF_KUNDE", assignee: "lena" });
  const aiClosed = makeTicket({
    id: "E",
    status: "ABGESCHLOSSEN",
    messages: [{ id: "x", direction: "out", authorType: "ai", author: "KI", text: "Danke", at: now.toISOString() }],
  });
  const correction = makeTicket({ id: "F", status: "NEU", flags: ["correction_needed"] });
  const all = [escalated, draft, mine, waiting, aiClosed, correction];

  it("counts every queue", () => {
    expect(queueCounts(all, "lena")).toEqual({
      todo: 3, drafts: 1, escalated: 1, mine: 2, waiting: 1, corrections: 1, ai_answered: 1, all: 6,
    });
    expect(queueCounts(all, null).mine).toBe(0);
  });

  it("closed tickets leave 'Meine'", () => {
    expect(inQueue({ ...mine, status: "ABGESCHLOSSEN" }, "mine", "lena")).toBe(false);
  });

  it("filters by team and category", () => {
    expect(applyFilter(all, { team: "pharmazie" }).map((t) => t.id)).toEqual(["A"]);
    expect(applyFilter(all, { category: "versand" })).toEqual([]);
  });

  it("sorts by priority, then oldest first", () => {
    const sorted = sortTickets([
      makeTicket({ id: "new-normal", priority: "normal", receivedAt: "2026-03-08T00:00:00Z" }),
      makeTicket({ id: "old-normal", priority: "normal", receivedAt: "2026-03-01T00:00:00Z" }),
      makeTicket({ id: "kritisch", priority: "kritisch", receivedAt: "2026-03-08T12:00:00Z" }),
    ]);
    expect(sorted.map((t) => t.id)).toEqual(["kritisch", "old-normal", "new-normal"]);
  });

  it("stats", () => {
    expect(inboxStats(all, now)).toMatchObject({ open: 5, unprocessed: 1, waiting: 1 });
  });
});

describe("sla", () => {
  it("is overdue when no real response arrived in time", () => {
    const t = makeTicket({ priority: "hoch", receivedAt: "2026-03-09T03:00:00.000Z" }); // 5 h ago, SLA 4 h
    expect(slaState(t, now).overdue).toBe(true);
    expect(slaState({ ...t, priority: "normal" }, now).overdue).toBe(false);
    expect(slaState({ ...t, status: "ABGESCHLOSSEN" }, now).overdue).toBe(false);
  });

  it("template acknowledgments do not count as a response", () => {
    const t = makeTicket({
      priority: "kritisch",
      receivedAt: "2026-03-09T06:00:00.000Z",
      messages: [{ id: "a", direction: "out", authorType: "template", author: null, text: "Eingang bestätigt", at: "2026-03-09T06:01:00.000Z" }],
    });
    expect(slaState(t, now)).toMatchObject({ overdue: true, respondedAt: null });
    const answered = { ...t, messages: [...t.messages, { ...t.messages[0], id: "b", authorType: "staff" as const }] };
    expect(slaState(answered, now).overdue).toBe(false);
  });

  it("formats ages compactly", () => {
    expect(formatAge("2026-03-09T07:48:00.000Z", now)).toBe("12 Min");
    expect(formatAge("2026-03-08T08:00:00.000Z", now)).toBe("24 Std");
    expect(formatAge("2026-02-19T09:14:00.000Z", now)).toBe("17 T");
  });
});

describe("replies and blocked actions", () => {
  it("signs with the staff member's real name and title", () => {
    expect(signReply("Guten Tag.  ", findStaff("miriam")!, "de")).toBe(
      "Guten Tag.\n\nMit freundlichen Grüßen\nDr. Miriam Kaya\nApothekerin\nSanvivo Versandapotheke",
    );
    expect(signReply("Hello.", findStaff("lena")!, "en")).toContain("Kind regards\nLena Hoffmann");
  });

  it("explains the medical gate instead of hiding it", () => {
    const ticket = makeTicket({ status: "ESKALIERT", flags: ["medical_question"] });
    expect(blockedActions(ticket, findStaff("lena")!)).toEqual([
      { to: "IN_BEARBEITUNG", label: "Übernehmen", reason: expect.stringContaining("Nur die Pharmazie") },
    ]);
    expect(blockedActions(ticket, findStaff("miriam")!)).toEqual([]);
  });
});

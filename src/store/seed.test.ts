import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildNewTicket, findKnownCustomer, nextTicketId, seedTickets } from "./seed";

const IMPORTED_AT = "2026-03-09T08:00:00.000Z";
const raw: unknown = JSON.parse(fs.readFileSync(path.join(__dirname, "../../data/inquiries.json"), "utf-8"));
const tickets = seedTickets(raw, IMPORTED_AT);
const byId = (id: string) => tickets.find((t) => t.id === id)!;

describe("seed import", () => {
  it("imports all 21 inquiries as NEU, sorted by receivedAt (ids are not chronological)", () => {
    expect(tickets).toHaveLength(21);
    expect(tickets.every((t) => t.status === "NEU" && t.triage === null)).toBe(true);
    expect(tickets[0].id).toBe("TKT-1007"); // oldest: 19.02.
    const times = tickets.map((t) => t.receivedAt);
    expect([...times].sort()).toEqual(times);
  });

  it("keeps null customer fields as null", () => {
    expect(byId("TKT-1006").customer).toEqual({ name: null, email: null, customerSince: null });
    expect(byId("TKT-1004").customer).toMatchObject({ name: null, email: "user8823@protonmail.com" });
    expect(byId("TKT-1016").customer.name).toBeNull();
  });

  it("handles empty threads", () => {
    for (const id of ["TKT-1006", "TKT-1007"]) {
      expect(byId(id).messages).toEqual([]);
      expect(byId(id).legacyReplies).toEqual([]);
    }
    expect(byId("TKT-1007").orders).toHaveLength(1); // orders survive an empty thread
  });

  it("splits old-bot replies out of the conversation", () => {
    const t1009 = byId("TKT-1009");
    expect(t1009.messages.map((m) => m.authorType)).toEqual(["customer", "customer"]);
    expect(t1009.messages.every((m) => m.direction === "in")).toBe(true);
    expect(t1009.legacyReplies).toHaveLength(2);
    expect(byId("TKT-1005").legacyReplies[0].text).toContain("00340434161094017531");
    expect(byId("TKT-1021").legacyReplies).toEqual([]); // two customer messages, no bot reply
    expect(byId("TKT-1021").messages).toHaveLength(2);
  });

  it("interprets source timestamps as Berlin time", () => {
    expect(byId("TKT-1001").receivedAt).toBe("2026-03-07T08:12:00.000Z");
    expect(byId("TKT-1001").messages[0].at).toBe("2026-03-07T08:12:00.000Z");
  });

  it("TKT-1021: receivedAt is moved to the earlier first message, with a data note", () => {
    const t = byId("TKT-1021");
    expect(t.receivedAt).toBe("2026-03-04T20:47:00.000Z"); // 21:47 Berlin, not received_at 09:00 next day
    const note = t.audit.find((a) => a.action === "Datenhinweis");
    expect(note?.detail).toContain("05.03.2026, 09:00");
    expect(note?.detail).toContain("04.03.2026, 21:47");
  });

  it("adds no data note when timestamps agree", () => {
    const withNotes = tickets.filter((t) => t.audit.some((a) => a.action === "Datenhinweis")).map((t) => t.id);
    expect(withNotes).toEqual(["TKT-1021"]);
  });

  it("maps orders including raw statuses", () => {
    expect(byId("TKT-1019").orders.map((o) => [o.orderId, o.status, o.totalEur])).toEqual([
      ["SV-88412", "zugestellt", 158.4],
      ["SV-87905", "erstattet", 118.5],
    ]);
  });

  it("audits the old bot's replies: badges, correction_needed, priority floor", () => {
    const flagged = tickets.filter((t) => t.flags.includes("correction_needed")).map((t) => t.id).sort();
    expect(flagged).toEqual([
      "TKT-1003", "TKT-1004", "TKT-1005", "TKT-1008", "TKT-1010", "TKT-1011",
      "TKT-1012", "TKT-1013", "TKT-1014", // invented deadlines / claimed actions
    ]);
    expect(byId("TKT-1003").priority).toBe("kritisch"); // dosing advice was sent
    expect(byId("TKT-1011").priority).toBe("kritisch"); // safety claim was sent
    expect(byId("TKT-1010").priority).toBe("hoch");
    expect(byId("TKT-1010").legacyReplies[0].violations.map((v) => v.code)).toContain("refund_promise");
    expect(byId("TKT-1010").audit.map((a) => a.action)).toContain("Altsystem-Prüfung: Korrektur nötig");
    expect(byId("TKT-1001").legacyReplies[0].violations).toEqual([]);
    expect(byId("TKT-1001").priority).toBe("normal");
  });

  it("rejects malformed input instead of importing half of it", () => {
    expect(() => seedTickets([{ id: "TKT-1" }], IMPORTED_AT)).toThrow();
  });
});

describe("new inquiries", () => {
  const at = "2026-03-09T09:00:00.000Z";

  it("attaches orders of a known customer, matching email case-insensitively", () => {
    const ticket = buildNewTicket(
      { channel: "email", subject: "Frage", text: "Wo ist mein Paket?", email: "A.Kueppers@WEB.de", name: null },
      tickets,
      at,
    );
    expect(ticket.id).toBe("TKT-1022");
    expect(ticket.orders.map((o) => o.orderId)).toEqual(["SV-88214"]);
    expect(ticket.customer.name).toBe("Andrea Küppers");
    expect(ticket.messages).toHaveLength(1);
    expect(ticket.status).toBe("NEU");
  });

  it("unknown email → no orders; missing email stays null", () => {
    const unknown = buildNewTicket(
      { channel: "chat", subject: "Hallo", text: "Test", email: "neu@example.org", name: "Neu Kunde" },
      tickets,
      at,
    );
    expect(unknown.orders).toEqual([]);
    expect(findKnownCustomer(tickets, null)).toBeNull();
    const anonymous = buildNewTicket({ channel: "chat", subject: "", text: "  ", email: "  ", name: null }, tickets, at);
    expect(anonymous.customer.email).toBeNull();
    expect(anonymous.messages).toEqual([]);
    expect(anonymous.subject).toBe("(ohne Betreff)");
  });

  it("merges orders across all tickets of the same customer", () => {
    expect(findKnownCustomer(tickets, "b.chaouki@gmail.com")?.orders).toHaveLength(2);
    expect(nextTicketId([])).toBe("TKT-1001");
  });
});

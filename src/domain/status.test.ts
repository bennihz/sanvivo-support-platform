import { describe, expect, it } from "vitest";
import { findStaff } from "./staff";
import {
  allowedActions,
  applyTransition,
  canTransition,
  type ActorRef,
  type TransitionPayload,
} from "./status";
import { makeTicket } from "./testing";
import type { Staff, Status } from "./types";

const lena = findStaff("lena")!; // support
const miriam = findStaff("miriam")!; // pharmazie
const AI: ActorRef = { kind: "ai" };
const SYSTEM: ActorRef = { kind: "system" };
const staff = (s: Staff): ActorRef => ({ kind: "staff", staff: s });

const REPLY: TransitionPayload = { reply: "Guten Tag, ..." };
const ESCALATION: TransitionPayload = { team: "support", reason: "Braucht einen Menschen" };

describe("canTransition — every allowed transition", () => {
  const cases: [Status, Status, ActorRef, TransitionPayload][] = [
    ["NEU", "KI_ENTWURF", AI, { draft: "Entwurf" }],
    ["NEU", "ESKALIERT", AI, ESCALATION],
    ["NEU", "ESKALIERT", SYSTEM, ESCALATION],
    ["NEU", "ESKALIERT", staff(lena), ESCALATION],
    ["NEU", "ABGESCHLOSSEN", AI, REPLY],
    ["NEU", "IN_BEARBEITUNG", staff(lena), {}],
    ["KI_ENTWURF", "ABGESCHLOSSEN", staff(lena), REPLY],
    ["KI_ENTWURF", "WARTET_AUF_KUNDE", staff(lena), REPLY],
    ["KI_ENTWURF", "IN_BEARBEITUNG", staff(lena), {}],
    ["KI_ENTWURF", "ESKALIERT", staff(lena), ESCALATION],
    ["ESKALIERT", "IN_BEARBEITUNG", staff(lena), {}],
    ["IN_BEARBEITUNG", "WARTET_AUF_KUNDE", staff(lena), REPLY],
    ["IN_BEARBEITUNG", "ABGESCHLOSSEN", staff(lena), REPLY],
    ["IN_BEARBEITUNG", "ABGESCHLOSSEN", staff(lena), { resolutionNote: "Telefonisch geklärt" }],
    ["IN_BEARBEITUNG", "ESKALIERT", staff(lena), ESCALATION],
    ["WARTET_AUF_KUNDE", "IN_BEARBEITUNG", staff(lena), {}],
    ["WARTET_AUF_KUNDE", "IN_BEARBEITUNG", SYSTEM, {}],
    ["WARTET_AUF_KUNDE", "ABGESCHLOSSEN", staff(lena), { resolutionNote: "Keine Rückmeldung" }],
    ["ABGESCHLOSSEN", "IN_BEARBEITUNG", staff(lena), { reason: "Kunde meldet sich erneut" }],
  ];

  it.each(cases)("%s → %s (%o)", (from, to, actor, payload) => {
    expect(canTransition(makeTicket({ status: from }), to, actor, payload)).toEqual({ ok: true });
  });
});

describe("canTransition — forbidden", () => {
  function reason(from: Status, to: Status, actor: ActorRef, payload: TransitionPayload = {}) {
    const result = canTransition(makeTicket({ status: from }), to, actor, payload);
    expect(result.ok).toBe(false);
    return result.ok ? "" : result.reason;
  }

  it("staff cannot close a NEU ticket directly — not even with a reply", () => {
    expect(reason("NEU", "ABGESCHLOSSEN", staff(lena))).toContain("nur die KI");
    expect(reason("NEU", "ABGESCHLOSSEN", staff(lena), REPLY)).toContain("nur die KI");
  });

  it("the AI cannot auto-close without sending a reply", () => {
    expect(reason("NEU", "ABGESCHLOSSEN", AI)).toContain("Antworttext");
  });

  it("ESKALIERT → ABGESCHLOSSEN is not a transition (named owner first)", () => {
    expect(reason("ESKALIERT", "ABGESCHLOSSEN", staff(lena), REPLY)).toContain("nicht erlaubt");
    expect(reason("ESKALIERT", "WARTET_AUF_KUNDE", staff(lena), REPLY)).toContain("nicht erlaubt");
  });

  it.each<Status>(["KI_ENTWURF", "ESKALIERT", "IN_BEARBEITUNG", "WARTET_AUF_KUNDE", "ABGESCHLOSSEN"])(
    "the AI never acts on a %s ticket",
    (from) => {
      expect(reason(from, "ESKALIERT", AI, ESCALATION)).toContain("nur bei neuen Tickets");
      expect(reason(from, "ABGESCHLOSSEN", AI, REPLY)).toContain("nur bei neuen Tickets");
    },
  );

  it("WARTET_AUF_KUNDE requires a reply in the same step", () => {
    expect(reason("KI_ENTWURF", "WARTET_AUF_KUNDE", staff(lena))).toContain("Antworttext");
    expect(reason("IN_BEARBEITUNG", "WARTET_AUF_KUNDE", staff(lena), { reply: "   " })).toContain("Antworttext");
  });

  it("closing from IN_BEARBEITUNG needs a reply or a resolution note", () => {
    expect(reason("IN_BEARBEITUNG", "ABGESCHLOSSEN", staff(lena))).toContain("Abschlussnotiz");
  });

  it("closing from WARTET_AUF_KUNDE needs a resolution note", () => {
    expect(reason("WARTET_AUF_KUNDE", "ABGESCHLOSSEN", staff(lena))).toContain("Abschlussnotiz");
  });

  it("escalation needs team and reason", () => {
    expect(reason("NEU", "ESKALIERT", staff(lena), { reason: "x" })).toContain("Team");
    expect(reason("NEU", "ESKALIERT", staff(lena), { team: "it" })).toContain("Begründung");
  });

  it("reopening needs a reason", () => {
    expect(reason("ABGESCHLOSSEN", "IN_BEARBEITUNG", staff(lena))).toContain("Grund");
  });

  it("the system cannot take over or reply", () => {
    expect(reason("NEU", "IN_BEARBEITUNG", SYSTEM)).toContain("darf nur");
    expect(reason("IN_BEARBEITUNG", "ABGESCHLOSSEN", SYSTEM, REPLY)).toContain("darf nur");
  });

  it("same status is rejected", () => {
    expect(reason("IN_BEARBEITUNG", "IN_BEARBEITUNG", staff(lena))).toContain("bereits");
  });

  it("no reply can be sent without an email address", () => {
    const ticket = makeTicket({ status: "KI_ENTWURF", customer: { name: null, email: null, customerSince: null } });
    const result = canTransition(ticket, "ABGESCHLOSSEN", staff(lena), REPLY);
    expect(result.ok).toBe(false);
    // …but a human can still close it with a note.
    const working = { ...ticket, status: "IN_BEARBEITUNG" as const };
    expect(canTransition(working, "ABGESCHLOSSEN", staff(lena), { resolutionNote: "Kein Inhalt" })).toEqual({ ok: true });
    expect(canTransition(working, "ABGESCHLOSSEN", staff(lena), REPLY).ok).toBe(false);
  });
});

describe("medical gate", () => {
  const medical = (status: Status) => makeTicket({ status, flags: ["medical_question"] });

  it("support cannot take over, answer or close a medical ticket", () => {
    expect(canTransition(medical("ESKALIERT"), "IN_BEARBEITUNG", staff(lena)).ok).toBe(false);
    expect(canTransition(medical("KI_ENTWURF"), "ABGESCHLOSSEN", staff(lena), REPLY).ok).toBe(false);
    expect(canTransition(medical("IN_BEARBEITUNG"), "WARTET_AUF_KUNDE", staff(lena), REPLY).ok).toBe(false);
    expect(canTransition(medical("ABGESCHLOSSEN"), "IN_BEARBEITUNG", staff(lena), { reason: "x" }).ok).toBe(false);
  });

  it("support may still route a medical ticket onwards", () => {
    expect(canTransition(medical("IN_BEARBEITUNG"), "ESKALIERT", staff(lena), { team: "pharmazie", reason: "x" })).toEqual({ ok: true });
  });

  it("pharmacy staff may do everything", () => {
    expect(canTransition(medical("ESKALIERT"), "IN_BEARBEITUNG", staff(miriam))).toEqual({ ok: true });
    expect(canTransition(medical("IN_BEARBEITUNG"), "ABGESCHLOSSEN", staff(miriam), REPLY)).toEqual({ ok: true });
  });
});

describe("allowedActions", () => {
  it("escalated ticket: only take over", () => {
    expect(allowedActions(makeTicket({ status: "ESKALIERT" }), lena).map((a) => a.to)).toEqual(["IN_BEARBEITUNG"]);
  });

  it("medical escalated ticket: nothing for support, take over for pharmacy", () => {
    const ticket = makeTicket({ status: "ESKALIERT", flags: ["medical_question"] });
    expect(allowedActions(ticket, lena)).toEqual([]);
    expect(allowedActions(ticket, miriam).map((a) => a.to)).toEqual(["IN_BEARBEITUNG"]);
  });

  it("draft without email: reply actions are hidden", () => {
    const ticket = makeTicket({ status: "KI_ENTWURF", customer: { name: null, email: null, customerSince: null } });
    expect(allowedActions(ticket, lena).map((a) => a.to)).toEqual(["IN_BEARBEITUNG", "ESKALIERT"]);
  });

  it("never offers AI-only transitions to staff", () => {
    expect(allowedActions(makeTicket({ status: "NEU" }), lena).map((a) => a.to)).toEqual(["ESKALIERT", "IN_BEARBEITUNG"]);
  });
});

describe("applyTransition", () => {
  let n = 0;
  const newId = () => `id-${++n}`;
  const at = "2026-03-09T08:00:00.000Z";

  it("take over sets the assignee and writes an audit event", () => {
    const before = makeTicket({ status: "ESKALIERT", team: "support" });
    const result = applyTransition(before, "IN_BEARBEITUNG", staff(lena), {}, at, newId);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.ticket.assignee).toBe("lena");
    expect(result.ticket.audit.at(-1)).toMatchObject({ actor: "Lena Hoffmann", action: "Status: Eskaliert → In Bearbeitung" });
    expect(before.status).toBe("ESKALIERT"); // input not mutated
    expect(before.audit).toHaveLength(0);
  });

  it("escalation sets the team and clears the assignee", () => {
    const before = makeTicket({ status: "IN_BEARBEITUNG", assignee: "lena" });
    const result = applyTransition(before, "ESKALIERT", staff(lena), { team: "buchhaltung", reason: "Doppelbuchung" }, at, newId);
    expect(result.ok && result.ticket).toMatchObject({ status: "ESKALIERT", team: "buchhaltung", assignee: null });
  });

  it("reply is appended as an outgoing staff message", () => {
    const result = applyTransition(makeTicket({ status: "KI_ENTWURF" }), "WARTET_AUF_KUNDE", staff(lena), REPLY, at, newId);
    expect(result.ok && result.ticket.messages.at(-1)).toMatchObject({
      direction: "out",
      authorType: "staff",
      author: "Lena Hoffmann",
      text: "Guten Tag, ...",
    });
  });

  it("rejected transition returns the reason and no ticket", () => {
    const result = applyTransition(makeTicket({ status: "ESKALIERT" }), "ABGESCHLOSSEN", staff(lena), REPLY, at, newId);
    expect(result.ok).toBe(false);
  });
});

/**
 * Ticket status machine (CLAUDE.md §6). Enforced server-side; the UI only
 * renders what allowedActions() returns. Pure functions — no I/O.
 */
import { STATUS_LABELS, TEAM_LABELS } from "./labels";
import { TEAMS, type Staff, type Status, type Team, type Ticket } from "./types";

export type ActorKind = "ai" | "system" | "staff";
export type ActorRef = { kind: "ai" } | { kind: "system" } | { kind: "staff"; staff: Staff };

export interface TransitionPayload {
  draft?: string; // AI draft (NEU → KI_ENTWURF)
  reply?: string; // reply text sent to the customer in the same step
  team?: Team; // escalation target
  reason?: string; // escalation or reopen reason
  resolutionNote?: string; // closing without (or in addition to) a reply
}

/** What a transition needs besides the right actor. */
export type Requirement =
  | "draft"
  | "reply"
  | "escalation"
  | "take_over"
  | "reply_or_note"
  | "note"
  | "reopen_reason"
  | "none";

interface Rule {
  from: Status;
  to: Status;
  actors: ActorKind[];
  requires: Requirement;
  label: string; // German action label for the UI
}

const RULES: Rule[] = [
  { from: "NEU", to: "KI_ENTWURF", actors: ["ai"], requires: "draft", label: "KI-Entwurf ablegen" },
  { from: "NEU", to: "ESKALIERT", actors: ["ai", "system", "staff"], requires: "escalation", label: "Eskalieren" },
  { from: "NEU", to: "ABGESCHLOSSEN", actors: ["ai"], requires: "reply", label: "Automatisch beantworten" },
  { from: "NEU", to: "IN_BEARBEITUNG", actors: ["staff"], requires: "take_over", label: "Übernehmen" },

  { from: "KI_ENTWURF", to: "ABGESCHLOSSEN", actors: ["staff"], requires: "reply", label: "Senden & abschließen" },
  { from: "KI_ENTWURF", to: "WARTET_AUF_KUNDE", actors: ["staff"], requires: "reply", label: "Senden & auf Kunde warten" },
  { from: "KI_ENTWURF", to: "IN_BEARBEITUNG", actors: ["staff"], requires: "take_over", label: "Übernehmen" },
  { from: "KI_ENTWURF", to: "ESKALIERT", actors: ["staff"], requires: "escalation", label: "Eskalieren" },

  // Escalated tickets need a named owner before anyone replies → only "take over" leads out.
  { from: "ESKALIERT", to: "IN_BEARBEITUNG", actors: ["staff"], requires: "take_over", label: "Übernehmen" },

  { from: "IN_BEARBEITUNG", to: "WARTET_AUF_KUNDE", actors: ["staff"], requires: "reply", label: "Senden & auf Kunde warten" },
  { from: "IN_BEARBEITUNG", to: "ABGESCHLOSSEN", actors: ["staff"], requires: "reply_or_note", label: "Abschließen" },
  { from: "IN_BEARBEITUNG", to: "ESKALIERT", actors: ["staff"], requires: "escalation", label: "Eskalieren" },

  { from: "WARTET_AUF_KUNDE", to: "IN_BEARBEITUNG", actors: ["staff", "system"], requires: "none", label: "Wieder aufnehmen" },
  { from: "WARTET_AUF_KUNDE", to: "ABGESCHLOSSEN", actors: ["staff"], requires: "note", label: "Abschließen" },

  { from: "ABGESCHLOSSEN", to: "IN_BEARBEITUNG", actors: ["staff"], requires: "reopen_reason", label: "Wieder öffnen" },
];

/** Staff actions on a medical ticket that only the pharmacy team may perform. */
const MEDICAL_GATED: Status[] = ["IN_BEARBEITUNG", "WARTET_AUF_KUNDE", "ABGESCHLOSSEN"];

export type Check = { ok: true } | { ok: false; reason: string };

const ACTOR_NAMES: Record<ActorKind, string> = { ai: "die KI", system: "das System", staff: "Mitarbeitende" };

function filled(value: string | undefined): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

function needsReply(rule: Rule): boolean {
  return rule.requires === "reply";
}

/** Checks that don't depend on the payload: actor, medical gate, contact data. */
function checkRule(ticket: Ticket, rule: Rule, actor: ActorRef): Check {
  if (!rule.actors.includes(actor.kind)) {
    const who = rule.actors.map((a) => ACTOR_NAMES[a]).join(" oder ");
    return { ok: false, reason: `„${STATUS_LABELS[rule.from]}“ → „${STATUS_LABELS[rule.to]}“ darf nur ${who} ausführen.` };
  }
  if (
    actor.kind === "staff" &&
    ticket.flags.includes("medical_question") &&
    MEDICAL_GATED.includes(rule.to) &&
    actor.staff.role !== "pharmazie"
  ) {
    return {
      ok: false,
      reason: "Medizinische Anfrage: Nur die Pharmazie darf dieses Ticket übernehmen, beantworten oder abschließen.",
    };
  }
  if (needsReply(rule) && !ticket.customer.email) {
    return { ok: false, reason: "Keine E-Mail-Adresse hinterlegt — es kann keine Antwort gesendet werden." };
  }
  return { ok: true };
}

function checkPayload(ticket: Ticket, rule: Rule, payload: TransitionPayload): Check {
  switch (rule.requires) {
    case "draft":
      return filled(payload.draft) ? { ok: true } : { ok: false, reason: "Ein KI-Entwurf ist erforderlich." };
    case "reply":
      return filled(payload.reply) ? { ok: true } : { ok: false, reason: "Der Antworttext fehlt." };
    case "escalation":
      if (!payload.team || !TEAMS.includes(payload.team)) {
        return { ok: false, reason: "Für die Eskalation muss ein Team gewählt werden." };
      }
      return filled(payload.reason)
        ? { ok: true }
        : { ok: false, reason: "Für die Eskalation ist eine Begründung erforderlich." };
    case "reply_or_note":
      if (filled(payload.reply) && !ticket.customer.email) {
        return { ok: false, reason: "Keine E-Mail-Adresse hinterlegt — bitte mit Abschlussnotiz schließen." };
      }
      return filled(payload.reply) || filled(payload.resolutionNote)
        ? { ok: true }
        : { ok: false, reason: "Zum Abschließen ist eine Antwort oder eine Abschlussnotiz erforderlich." };
    case "note":
      return filled(payload.resolutionNote) ? { ok: true } : { ok: false, reason: "Die Abschlussnotiz fehlt." };
    case "reopen_reason":
      return filled(payload.reason)
        ? { ok: true }
        : { ok: false, reason: "Bitte einen Grund für das Wiedereröffnen angeben." };
    case "take_over":
    case "none":
      return { ok: true };
  }
}

function findRule(from: Status, to: Status): Rule | undefined {
  return RULES.find((r) => r.from === from && r.to === to);
}

export function canTransition(ticket: Ticket, to: Status, actor: ActorRef, payload: TransitionPayload = {}): Check {
  const from = ticket.status;
  if (actor.kind === "ai" && from !== "NEU") {
    return { ok: false, reason: "Die KI handelt nur bei neuen Tickets — hier hat bereits ein Mensch übernommen." };
  }
  if (from === to) {
    return { ok: false, reason: `Das Ticket ist bereits im Status „${STATUS_LABELS[to]}“.` };
  }
  const rule = findRule(from, to);
  if (!rule) {
    return { ok: false, reason: `Wechsel von „${STATUS_LABELS[from]}“ nach „${STATUS_LABELS[to]}“ ist nicht erlaubt.` };
  }
  const ruleCheck = checkRule(ticket, rule, actor);
  if (!ruleCheck.ok) return ruleCheck;
  return checkPayload(ticket, rule, payload);
}

export interface AllowedAction {
  to: Status;
  label: string;
  requires: Requirement;
}

/** Actions this staff member may start on the ticket (payload is collected by the UI). */
export function allowedActions(ticket: Ticket, staff: Staff): AllowedAction[] {
  const actor: ActorRef = { kind: "staff", staff };
  return RULES.filter((r) => r.from === ticket.status && checkRule(ticket, r, actor).ok).map((r) => ({
    to: r.to,
    label: r.label,
    requires: r.requires,
  }));
}

export interface BlockedAction {
  to: Status;
  label: string;
  reason: string;
}

/**
 * Staff actions that exist for this status but are blocked for this person or
 * ticket (medical gate, missing email) — so the UI can say WHY, not just hide them.
 */
export function blockedActions(ticket: Ticket, staff: Staff): BlockedAction[] {
  const actor: ActorRef = { kind: "staff", staff };
  const blocked: BlockedAction[] = [];
  for (const r of RULES) {
    if (r.from !== ticket.status || !r.actors.includes("staff")) continue;
    const check = checkRule(ticket, r, actor);
    if (!check.ok) blocked.push({ to: r.to, label: r.label, reason: check.reason });
  }
  return blocked;
}

export function actorLabel(actor: ActorRef): string {
  if (actor.kind === "ai") return "KI";
  if (actor.kind === "system") return "System";
  return actor.staff.name;
}

export type TransitionResult = { ok: true; ticket: Ticket } | { ok: false; reason: string };

/**
 * Validates and applies a transition, returning a NEW ticket (input is not mutated).
 * Effects: status, assignee on take-over, team on escalation, reply message,
 * resolution note, audit event, updatedAt.
 */
export function applyTransition(
  ticket: Ticket,
  to: Status,
  actor: ActorRef,
  payload: TransitionPayload,
  at: string,
  newId: () => string,
): TransitionResult {
  const check = canTransition(ticket, to, actor, payload);
  if (!check.ok) return check;
  const rule = findRule(ticket.status, to)!; // exists, canTransition passed

  const next: Ticket = {
    ...ticket,
    status: to,
    messages: [...ticket.messages],
    notes: [...ticket.notes],
    audit: [...ticket.audit],
    updatedAt: at,
  };
  const details: string[] = [];

  if (to === "IN_BEARBEITUNG" && actor.kind === "staff") {
    next.assignee = actor.staff.id;
  }
  if (rule.requires === "escalation" && payload.team) {
    next.team = payload.team;
    next.assignee = null; // handed to the team; someone there takes it over by name
    details.push(`An ${TEAM_LABELS[payload.team]}: ${payload.reason!.trim()}`);
  }
  if (rule.requires === "reopen_reason") {
    details.push(`Grund: ${payload.reason!.trim()}`);
  }
  const sendsReply = (rule.requires === "reply" || rule.requires === "reply_or_note") && filled(payload.reply);
  if (sendsReply) {
    next.messages.push({
      id: newId(),
      direction: "out",
      authorType: actor.kind === "staff" ? "staff" : "ai",
      author: actor.kind === "staff" ? actor.staff.name : "KI-Assistent",
      text: payload.reply!.trim(),
      at,
    });
    details.push("Antwort gesendet");
  }
  if ((rule.requires === "reply_or_note" || rule.requires === "note") && filled(payload.resolutionNote)) {
    next.notes.push({ id: newId(), at, author: actorLabel(actor), text: payload.resolutionNote!.trim() });
    details.push("Abschlussnotiz");
  }

  next.audit.push({
    at,
    actor: actorLabel(actor),
    action: `Status: ${STATUS_LABELS[ticket.status]} → ${STATUS_LABELS[to]}`,
    ...(details.length > 0 ? { detail: details.join(" · ") } : {}),
  });
  return { ok: true, ticket: next };
}

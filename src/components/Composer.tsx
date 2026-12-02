"use client";
import { useState } from "react";
import { signature } from "@/domain/reply";
import type { AllowedAction, BlockedAction } from "@/domain/status";
import type { Staff, Ticket } from "@/domain/types";
import type { ActionBody } from "./ActionsPanel";

interface Props {
  ticket: Ticket;
  staff: Staff;
  allowed: AllowedAction[];
  blocked: BlockedAction[];
  busy: boolean;
  onAction: (body: ActionBody, success: string) => Promise<boolean>;
}

/**
 * The AI draft prefills the composer only when a reply can be sent, and never for
 * medical questions or manipulation attempts (a pharmacist writes those from scratch).
 */
function initialDraft(ticket: Ticket, canReply: boolean): string {
  if (!canReply) return "";
  if (ticket.flags.includes("medical_question") || ticket.flags.includes("prompt_injection")) return "";
  return ticket.triage?.draftReply ?? "";
}

function whyNoReply(ticket: Ticket, blocked: BlockedAction[]): string {
  if (!ticket.customer.email) return "Keine E-Mail-Adresse — Antworten ist nicht möglich, nur interne Notizen und Abschluss mit Notiz.";
  // A blocked step on the way to replying (medical gate) is the real reason.
  if (blocked.length > 0) return blocked[0].reason;
  switch (ticket.status) {
    case "NEU":
    case "ESKALIERT":
      return "Zum Antworten das Ticket zuerst übernehmen.";
    case "WARTET_AUF_KUNDE":
      return "Zum Antworten das Ticket wieder aufnehmen.";
    case "ABGESCHLOSSEN":
      return "Das Ticket ist abgeschlossen. Zum Antworten wieder öffnen.";
    default:
      return "Antworten ist in diesem Status nicht möglich.";
  }
}

/** Reply to the customer (signed with the staff member's name) or add an internal note. */
export function Composer({ ticket, staff, allowed, blocked, busy, onAction }: Props) {
  const canClose = allowed.some((a) => a.to === "ABGESCHLOSSEN" && (a.requires === "reply" || a.requires === "reply_or_note"));
  const canWait = allowed.some((a) => a.to === "WARTET_AUF_KUNDE" && a.requires === "reply");
  const canReply = canClose || canWait;
  const [prefilled] = useState(() => initialDraft(ticket, canReply));
  const [text, setText] = useState(prefilled);
  const empty = !text.trim();
  const showDraftHint = prefilled !== "" && text === prefilled;

  async function send(body: ActionBody, success: string) {
    if (await onAction(body, success)) setText("");
  }

  const button = "rounded px-3 py-1.5 text-sm disabled:opacity-50";

  return (
    <section className="rounded-md border border-zinc-200 bg-white">
      {showDraftHint && (
        <p
          className={`rounded-t-md border-b px-3 py-1.5 text-xs ${
            ticket.triage?.violations.length
              ? "border-red-200 bg-red-50 text-red-800"
              : "border-teal-100 bg-teal-50 text-teal-900"
          }`}
        >
          {ticket.triage?.violations.length
            ? "KI-Entwurf mit Regelverstößen (siehe KI-Analyse) — unbedingt überarbeiten."
            : "Vorausgefüllt mit dem KI-Entwurf — bitte prüfen und bei Bedarf anpassen."}
        </p>
      )}
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={7}
        placeholder={canReply ? "Antwort an den Kunden (Sie-Form) oder interne Notiz …" : "Interne Notiz …"}
        className="block w-full resize-y rounded-t-md border-0 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
      />
      {canReply && (
        <p className="whitespace-pre-wrap border-t border-dashed border-zinc-200 px-3 py-2 text-xs text-zinc-400">
          {"Wird automatisch signiert:\n"}
          {signature(staff, ticket.triage?.language ?? "de")}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 border-t border-zinc-100 bg-zinc-50 px-3 py-2">
        {canClose && (
          <button
            disabled={busy || empty}
            onClick={() => send({ type: "reply", text, then: "close" }, "Antwort gesendet, Ticket abgeschlossen.")}
            className={`${button} bg-teal-700 font-medium text-white hover:bg-teal-800`}
          >
            Senden & abschließen
          </button>
        )}
        {canWait && (
          <button
            disabled={busy || empty}
            onClick={() => send({ type: "reply", text, then: "wait" }, "Antwort gesendet, wartet auf Kunde.")}
            className={`${button} border border-teal-700 text-teal-800 hover:bg-teal-50`}
          >
            Senden & auf Kunde warten
          </button>
        )}
        <button
          disabled={busy || empty}
          onClick={() => send({ type: "note", text }, "Interne Notiz gespeichert.")}
          className={`${button} border border-yellow-300 bg-yellow-50 text-yellow-900 hover:bg-yellow-100`}
        >
          Interne Notiz
        </button>
        {!canReply && <span className="text-xs text-zinc-500">{whyNoReply(ticket, blocked)}</span>}
      </div>
    </section>
  );
}

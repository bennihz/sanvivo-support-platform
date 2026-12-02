"use client";
import { useState } from "react";
import { TEAM_LABELS } from "@/domain/labels";
import type { AllowedAction, BlockedAction } from "@/domain/status";
import { TEAMS, type Team, type Ticket } from "@/domain/types";
import { Card } from "./Sidebar";

export type ActionBody =
  | { type: "take_over" }
  | { type: "escalate"; team: Team; reason: string }
  | { type: "reply"; text: string; then: "close" | "wait" }
  | { type: "close"; note: string }
  | { type: "reopen"; reason: string }
  | { type: "note"; text: string };

interface Props {
  ticket: Ticket;
  allowed: AllowedAction[];
  blocked: BlockedAction[];
  busy: boolean;
  onAction: (body: ActionBody, success: string) => Promise<boolean>;
}

type OpenForm = "escalate" | "close" | "reopen" | null;

/** Status actions except replying (that's the composer). Only allowedActions are rendered. */
export function ActionsPanel({ ticket, allowed, blocked, busy, onAction }: Props) {
  const [open, setOpen] = useState<OpenForm>(null);
  const [text, setText] = useState("");
  const [team, setTeam] = useState<Team>(ticket.flags.includes("medical_question") ? "pharmazie" : "support");

  const takeOver = allowed.find((a) => a.to === "IN_BEARBEITUNG" && (a.requires === "take_over" || a.requires === "none"));
  const reopen = allowed.find((a) => a.requires === "reopen_reason");
  const escalate = allowed.find((a) => a.to === "ESKALIERT");
  const closeWithNote = allowed.find((a) => a.to === "ABGESCHLOSSEN" && (a.requires === "note" || a.requires === "reply_or_note"));
  const canReply = allowed.some((a) => a.requires === "reply" || a.requires === "reply_or_note");

  function toggle(form: OpenForm) {
    setOpen(open === form ? null : form);
    setText("");
  }

  async function submit(body: ActionBody, success: string) {
    if (await onAction(body, success)) {
      setOpen(null);
      setText("");
    }
  }

  const button = "rounded border px-3 py-1.5 text-sm disabled:opacity-50";
  const nothing = !takeOver && !reopen && !escalate && !closeWithNote;

  return (
    <Card title="Aktionen">
      <div className="flex flex-col gap-2">
        {takeOver && (
          <button
            disabled={busy}
            onClick={() => submit({ type: "take_over" }, "Ticket übernommen.")}
            className={`${button} border-teal-700 bg-teal-700 font-medium text-white hover:bg-teal-800`}
          >
            {takeOver.label}
          </button>
        )}

        <div className="flex flex-wrap gap-2">
          {escalate && (
            <button disabled={busy} onClick={() => toggle("escalate")} className={`${button} border-zinc-300 hover:bg-zinc-50`}>
              Eskalieren …
            </button>
          )}
          {closeWithNote && (
            <button disabled={busy} onClick={() => toggle("close")} className={`${button} border-zinc-300 hover:bg-zinc-50`}>
              Ohne Antwort abschließen …
            </button>
          )}
          {reopen && (
            <button disabled={busy} onClick={() => toggle("reopen")} className={`${button} border-zinc-300 hover:bg-zinc-50`}>
              Wieder öffnen …
            </button>
          )}
        </div>

        {open === "escalate" && escalate && (
          <form
            className="flex flex-col gap-2 rounded bg-zinc-50 p-2"
            onSubmit={(e) => {
              e.preventDefault();
              submit({ type: "escalate", team, reason: text }, `An ${TEAM_LABELS[team]} eskaliert.`);
            }}
          >
            <select value={team} onChange={(e) => setTeam(e.target.value as Team)} className="rounded border border-zinc-300 bg-white px-2 py-1">
              {TEAMS.map((t) => (
                <option key={t} value={t}>
                  {TEAM_LABELS[t]}
                </option>
              ))}
            </select>
            <textarea
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Begründung (Pflicht)"
              rows={2}
              className="rounded border border-zinc-300 bg-white px-2 py-1"
            />
            <button disabled={busy || !text.trim()} className={`${button} border-zinc-800 bg-zinc-800 text-white`}>
              Eskalieren
            </button>
          </form>
        )}

        {open === "close" && closeWithNote && (
          <form
            className="flex flex-col gap-2 rounded bg-zinc-50 p-2"
            onSubmit={(e) => {
              e.preventDefault();
              submit({ type: "close", note: text }, "Ticket abgeschlossen.");
            }}
          >
            <textarea
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Abschlussnotiz: Was wurde erledigt? (Pflicht, nur intern)"
              rows={3}
              className="rounded border border-zinc-300 bg-white px-2 py-1"
            />
            <button disabled={busy || !text.trim()} className={`${button} border-zinc-800 bg-zinc-800 text-white`}>
              Abschließen
            </button>
          </form>
        )}

        {open === "reopen" && reopen && (
          <form
            className="flex flex-col gap-2 rounded bg-zinc-50 p-2"
            onSubmit={(e) => {
              e.preventDefault();
              submit({ type: "reopen", reason: text }, "Ticket wieder geöffnet.");
            }}
          >
            <textarea
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Grund für das Wiedereröffnen (Pflicht)"
              rows={2}
              className="rounded border border-zinc-300 bg-white px-2 py-1"
            />
            <button disabled={busy || !text.trim()} className={`${button} border-zinc-800 bg-zinc-800 text-white`}>
              Wieder öffnen
            </button>
          </form>
        )}

        {canReply && <p className="text-xs text-zinc-500">Antworten über das Textfeld unter dem Verlauf.</p>}
        {nothing && !canReply && blocked.length === 0 && (
          <p className="text-xs text-zinc-500">Für diesen Status sind keine Aktionen möglich.</p>
        )}

        {blocked.length > 0 && <BlockedList blocked={blocked} />}
      </div>
    </Card>
  );
}

/** Explains why actions are unavailable (e.g. medical gate) instead of silently hiding them. */
function BlockedList({ blocked }: { blocked: BlockedAction[] }) {
  const byReason = new Map<string, string[]>();
  for (const b of blocked) byReason.set(b.reason, [...(byReason.get(b.reason) ?? []), b.label]);
  return (
    <div className="flex flex-col gap-1 rounded border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
      {[...byReason.entries()].map(([reason, labels]) => (
        <p key={reason}>
          <span className="font-medium">Gesperrt ({[...new Set(labels)].join(", ")}):</span> {reason}
        </p>
      ))}
    </div>
  );
}

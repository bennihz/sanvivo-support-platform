"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { TicketDetail as Detail } from "@/app/api/http";
import { formatDateTime } from "@/domain/clock";
import { CATEGORY_LABELS, CHANNEL_LABELS, TEAM_LABELS } from "@/domain/labels";
import { formatAge } from "@/domain/sla";
import { findStaff } from "@/domain/staff";
import { ActionsPanel, type ActionBody } from "./ActionsPanel";
import { FlagList, PriorityBadge, StatusBadge } from "./badges";
import { api, INBOX_URL_KEY, isTyping, notifyDataChanged, onDataChanged, useStaff } from "./client";
import { Composer } from "./Composer";
import { AnalysisCard } from "./AnalysisCard";
import { AuditCard, CustomerCard } from "./Sidebar";
import { Thread } from "./Thread";
import { useToast } from "./Toasts";

export function TicketDetail({ id }: { id: string }) {
  const router = useRouter();
  const staff = useStaff();
  const toast = useToast();
  const [state, setState] = useState<{ data?: Detail; error?: string } | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!staff) return;
    let cancelled = false;
    api<Detail>(`/api/tickets/${encodeURIComponent(id)}`, staff)
      .then((data) => !cancelled && setState({ data }))
      .catch((e: Error) => !cancelled && setState({ error: e.message }));
    return () => {
      cancelled = true;
    };
  }, [id, staff, reloadToken]);

  useEffect(() => onDataChanged(() => setReloadToken((n) => n + 1)), []);

  const backToInbox = useCallback(() => {
    router.push(sessionStorage.getItem(INBOX_URL_KEY) ?? "/");
  }, [router]);

  // Esc: leave a text field first, otherwise back to the inbox view we came from.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (isTyping(e)) {
        (e.target as HTMLElement).blur();
        return;
      }
      backToInbox();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [backToInbox]);

  const onAction = useCallback(
    async (body: ActionBody, success: string): Promise<boolean> => {
      setBusy(true);
      try {
        const data = await api<Detail>(`/api/tickets/${encodeURIComponent(id)}/actions`, staff, { method: "POST", body });
        setState({ data });
        toast(success);
        notifyDataChanged();
        return true;
      } catch (e) {
        toast((e as Error).message, "error");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [id, staff, toast],
  );

  const runAnalysis = useCallback(async () => {
    setBusy(true);
    try {
      const data = await api<Detail>(`/api/tickets/${encodeURIComponent(id)}/triage`, staff, { method: "POST" });
      setState({ data });
      toast(data.ticket.triage?.error ? "KI nicht verfügbar — Ticket an Menschen übergeben." : "KI-Analyse aktualisiert.");
      notifyDataChanged();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }, [id, staff, toast]);

  if (state?.error) {
    return (
      <div className="p-8 text-sm">
        <p className="text-red-700">{state.error}</p>
        <button onClick={backToInbox} className="mt-3 text-teal-700 underline">
          Zurück zum Posteingang
        </button>
      </div>
    );
  }
  if (!state?.data || !staff) return <p className="p-8 text-sm text-zinc-500">Lade Ticket …</p>;

  const { ticket, sla, allowedActions, blockedActions, now, rules } = state.data;
  const assignee = findStaff(ticket.assignee);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-zinc-200 bg-white px-4 py-3">
        <div className="flex items-center gap-3 text-xs text-zinc-500">
          <button onClick={backToInbox} className="hover:text-zinc-900">
            ← Posteingang <kbd className="ml-1 rounded border border-zinc-300 px-1">Esc</kbd>
          </button>
          <span className="font-mono">{ticket.id}</span>
          <span>{CHANNEL_LABELS[ticket.channel]}</span>
          <span>Eingang {formatDateTime(ticket.receivedAt)} ({formatAge(ticket.receivedAt, new Date(now))})</span>
        </div>
        <h1 className="mt-1 text-lg font-semibold text-zinc-900">{ticket.subject}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          <StatusBadge status={ticket.status} />
          <PriorityBadge priority={ticket.priority} />
          <span className="text-zinc-600">
            {ticket.category ? CATEGORY_LABELS[ticket.category] : "Keine Kategorie"} ·{" "}
            {ticket.team ? TEAM_LABELS[ticket.team] : "Kein Team"} ·{" "}
            {assignee ? `Bearbeitet von ${assignee.name}` : "Nicht zugewiesen"}
          </span>
          <span className={sla.overdue ? "font-medium text-red-700" : "text-zinc-500"}>
            {sla.respondedAt
              ? `Erstantwort ${formatDateTime(sla.respondedAt)}`
              : `Erstantwort fällig ${formatDateTime(sla.dueAt)}${sla.overdue ? " — überschritten" : ""}`}
          </span>
          <FlagList flags={ticket.flags} long />
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-auto p-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-4">
          <Thread ticket={ticket} />
          <Composer
            key={`${ticket.id}-${ticket.status}-${staff.id}-${ticket.triage?.analyzedAt ?? ""}`}
            ticket={ticket}
            staff={staff}
            allowed={allowedActions}
            blocked={blockedActions}
            busy={busy}
            onAction={onAction}
          />
        </div>
        <aside className="flex flex-col gap-4">
          <CustomerCard ticket={ticket} />
          <AnalysisCard
            key={ticket.triage?.analyzedAt ?? "none"}
            triage={ticket.triage}
            rules={rules}
            busy={busy}
            onAnalyze={runAnalysis}
          />
          <ActionsPanel
            key={`${ticket.id}-${ticket.status}-${staff.id}`}
            ticket={ticket}
            allowed={allowedActions}
            blocked={blockedActions}
            busy={busy}
            onAction={onAction}
          />
          <AuditCard ticket={ticket} />
        </aside>
      </div>
    </div>
  );
}

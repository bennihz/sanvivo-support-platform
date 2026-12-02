"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { CATEGORY_LABELS, TEAM_LABELS } from "@/domain/labels";
import { QUEUES, type InboxStats, type QueueKey, type TicketRow } from "@/domain/queues";
import { formatAge } from "@/domain/sla";
import { CATEGORIES, TEAMS } from "@/domain/types";
import { api, INBOX_URL_KEY, isTyping, onDataChanged, useStaff } from "./client";
import { FlagList, PriorityDot, StatusBadge } from "./badges";
import { ProcessBanner } from "./ProcessBanner";

interface ListResponse {
  now: string;
  rows: TicketRow[];
  counts: Record<QueueKey, number>;
  stats: InboxStats;
  newIds: string[];
  clusters: { product: string; count: number; ticketIds: string[] }[];
}

const DEFAULT_QUEUE: QueueKey = "todo";
const NO_ROWS: TicketRow[] = [];

export function Inbox() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const staff = useStaff();

  const queue = (searchParams.get("queue") as QueueKey | null) ?? DEFAULT_QUEUE;
  const urlQuery = searchParams.get("q") ?? "";
  const team = searchParams.get("team") ?? "";
  const category = searchParams.get("category") ?? "";
  const paramString = searchParams.toString();

  // Result is tagged with the request key, so "loading" = result belongs to another key.
  const requestKey = `${paramString}|${staff?.id ?? ""}`;
  const [result, setResult] = useState<{ key: string; data?: ListResponse; error?: string } | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [selected, setSelected] = useState(0);
  const [searchText, setSearchText] = useState(urlQuery);
  const searchRef = useRef<HTMLInputElement>(null);

  // Back/forward navigation changes the URL without typing: follow it. (Adjusting state
  // during render is React's recommended pattern; the trim check avoids fighting the debounce.)
  const [syncedQuery, setSyncedQuery] = useState(urlQuery);
  if (urlQuery !== syncedQuery) {
    setSyncedQuery(urlQuery);
    if (urlQuery !== searchText.trim()) setSearchText(urlQuery);
  }

  const updateParams = useCallback(
    (changes: Record<string, string>) => {
      const next = new URLSearchParams(paramString);
      for (const [k, v] of Object.entries(changes)) {
        if (v) next.set(k, v);
        else next.delete(k);
      }
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [paramString, pathname, router],
  );

  // Remember where the inbox was, so Esc on a ticket returns to the same view.
  useEffect(() => {
    sessionStorage.setItem(INBOX_URL_KEY, paramString ? `/?${paramString}` : "/");
  }, [paramString]);

  // Load list whenever URL, staff or data change.
  useEffect(() => {
    if (!staff) return;
    let cancelled = false;
    // Always send the queue: the URL omits the default tab, and the API's own default is "all".
    const apiParams = new URLSearchParams(paramString);
    apiParams.set("queue", queue);
    api<ListResponse>(`/api/tickets?${apiParams}`, staff)
      .then((data) => !cancelled && setResult({ key: requestKey, data }))
      .catch((e: Error) => !cancelled && setResult({ key: requestKey, error: e.message }));
    return () => {
      cancelled = true;
    };
  }, [paramString, queue, staff, requestKey, reloadToken]);

  useEffect(() => onDataChanged(() => setReloadToken((n) => n + 1)), []);

  // Debounced search → URL.
  useEffect(() => {
    if (searchText === urlQuery) return;
    const timer = setTimeout(() => updateParams({ q: searchText.trim() }), 250);
    return () => clearTimeout(timer);
  }, [searchText, urlQuery, updateParams]);

  const data = result?.data;
  const rows = data?.rows ?? NO_ROWS;
  const loading = result?.key !== requestKey;
  const selectedIndex = Math.min(selected, Math.max(0, rows.length - 1));

  // Keyboard: j/k move, Enter opens, "/" focuses search, Esc leaves the search field.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && document.activeElement === searchRef.current) {
        searchRef.current?.blur();
        return;
      }
      if (isTyping(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "j") {
        setSelected(Math.min(selectedIndex + 1, rows.length - 1));
      } else if (e.key === "k") {
        setSelected(Math.max(selectedIndex - 1, 0));
      } else if (e.key === "Enter" && rows[selectedIndex]) {
        router.push(`/tickets/${rows[selectedIndex].id}`);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [rows, selectedIndex, router]);

  useEffect(() => {
    document.querySelector(`[data-row="${selectedIndex}"]`)?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex]);

  const now = data ? new Date(data.now) : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {data && <StatsStrip stats={data.stats} />}
      {data?.clusters.map((c) => (
        <div key={c.product} className="flex flex-wrap items-center gap-2 border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-900">
          <span className="font-semibold">
            Mögliche Chargen-Häufung: {c.product} ({c.count} Vorfälle) — Apothekenleitung informieren (REK-6)
          </span>
          {c.ticketIds.map((id) => (
            <Link key={id} href={`/tickets/${id}`} className="font-mono text-xs underline">
              {id}
            </Link>
          ))}
        </div>
      ))}
      {data && data.newIds.length > 0 && (
        <ProcessBanner newIds={data.newIds} onProgress={() => setReloadToken((n) => n + 1)} />
      )}

      <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 bg-white px-4 pt-2">
        {QUEUES.map((q) => (
          <button
            key={q.key}
            onClick={() => {
              setSelected(0);
              updateParams({ queue: q.key === DEFAULT_QUEUE ? "" : q.key });
            }}
            className={`-mb-px border-b-2 px-2 pb-2 text-sm ${
              queue === q.key ? "border-teal-700 font-medium text-zinc-900" : "border-transparent text-zinc-500 hover:text-zinc-800"
            }`}
          >
            {q.label} <span className="ml-0.5 text-xs text-zinc-400">{data?.counts[q.key] ?? "–"}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 bg-zinc-50 px-4 py-2 text-sm">
        <input
          ref={searchRef}
          value={searchText}
          onChange={(e) => {
            setSelected(0);
            setSearchText(e.target.value);
          }}
          placeholder="Suchen: Name, E-Mail, Bestellnr., Text …  ( / )"
          className="w-80 rounded border border-zinc-300 bg-white px-2 py-1"
        />
        <select
          value={team}
          onChange={(e) => updateParams({ team: e.target.value })}
          className="rounded border border-zinc-300 bg-white px-2 py-1"
        >
          <option value="">Alle Teams</option>
          {TEAMS.map((t) => (
            <option key={t} value={t}>
              {TEAM_LABELS[t]}
            </option>
          ))}
        </select>
        <select
          value={category}
          onChange={(e) => updateParams({ category: e.target.value })}
          className="rounded border border-zinc-300 bg-white px-2 py-1"
        >
          <option value="">Alle Kategorien</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABELS[c]}
            </option>
          ))}
        </select>
        <span className="ml-auto text-xs text-zinc-400">j/k auswählen · Enter öffnen · / suchen</span>
      </div>

      <div className="min-h-0 flex-1 overflow-auto bg-white">
        {result?.error && !loading ? (
          <p className="p-6 text-sm text-red-700">Posteingang konnte nicht geladen werden: {result.error}</p>
        ) : !data ? (
          <p className="p-6 text-sm text-zinc-500">Lade Posteingang …</p>
        ) : rows.length === 0 ? (
          <EmptyState queue={queue} unprocessed={data.stats.unprocessed} hasFilter={!!(urlQuery || team || category)} />
        ) : (
          <table className={`w-full text-sm ${loading ? "opacity-60" : ""}`}>
            <thead className="sticky top-0 bg-white text-left text-xs text-zinc-500 shadow-[0_1px_0_#e4e4e7]">
              <tr>
                <th className="w-6 px-3 py-2"></th>
                <th className="px-2 py-2 font-medium">ID</th>
                <th className="px-2 py-2 font-medium">Betreff</th>
                <th className="px-2 py-2 font-medium">Kategorie</th>
                <th className="px-2 py-2 font-medium">Kunde</th>
                <th className="px-2 py-2 font-medium">Status</th>
                <th className="px-2 py-2 font-medium">Team</th>
                <th className="px-2 py-2 text-right font-medium">Alter</th>
                <th className="px-2 py-2 font-medium">Hinweise</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr
                  key={row.id}
                  data-row={i}
                  onClick={() => router.push(`/tickets/${row.id}`)}
                  onMouseEnter={() => setSelected(i)}
                  className={`cursor-pointer border-b border-zinc-100 ${i === selectedIndex ? "bg-teal-50/60" : "hover:bg-zinc-50"}`}
                >
                  <td className="px-3 py-2">
                    <PriorityDot priority={row.priority} />
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 font-mono text-xs text-zinc-500">
                    <Link href={`/tickets/${row.id}`} onClick={(e) => e.stopPropagation()}>
                      {row.id}
                    </Link>
                  </td>
                  <td className="max-w-80 truncate px-2 py-2 text-zinc-900" title={row.subject}>
                    {row.subject}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-zinc-600">
                    {row.category ? CATEGORY_LABELS[row.category] : <span className="text-zinc-400">—</span>}
                  </td>
                  <td className="max-w-56 truncate px-2 py-2" title={row.customerName ?? undefined}>
                    {row.customerEmail ?? <span className="text-red-700">keine E-Mail</span>}
                  </td>
                  <td className="px-2 py-2">
                    <StatusBadge status={row.status} />
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-zinc-600">
                    {row.team ? TEAM_LABELS[row.team] : <span className="text-zinc-400">—</span>}
                  </td>
                  <td
                    className={`whitespace-nowrap px-2 py-2 text-right tabular-nums ${row.overdue ? "font-medium text-red-700" : "text-zinc-600"}`}
                    title={row.overdue ? "Erstantwort-Frist überschritten" : undefined}
                  >
                    {now ? formatAge(row.receivedAt, now) : ""}
                  </td>
                  <td className="px-2 py-2">
                    <FlagList flags={row.flags} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function StatsStrip({ stats }: { stats: InboxStats }) {
  const item = (label: string, value: number, tone = "text-zinc-900") => (
    <div className="flex items-baseline gap-1.5">
      <span className={`text-base font-semibold tabular-nums ${tone}`}>{value}</span>
      <span className="text-xs text-zinc-500">{label}</span>
    </div>
  );
  return (
    <div className="flex flex-wrap gap-6 border-b border-zinc-200 bg-white px-4 py-2">
      {item("offen", stats.open)}
      {item("Frist überschritten", stats.overdue, stats.overdue > 0 ? "text-red-700" : undefined)}
      {item("kritisch/hoch", stats.urgent, stats.urgent > 0 ? "text-orange-600" : undefined)}
      {item("warten auf Kunde", stats.waiting)}
      {item("noch nicht von der KI verarbeitet", stats.unprocessed)}
    </div>
  );
}

function EmptyState({ queue, unprocessed, hasFilter }: { queue: QueueKey; unprocessed: number; hasFilter: boolean }) {
  return (
    <div className="p-8 text-sm text-zinc-500">
      <p>{hasFilter ? "Keine Tickets passen zu Suche und Filtern." : "Keine Tickets in dieser Ansicht."}</p>
      {queue !== "all" && unprocessed > 0 && (
        <p className="mt-2">
          {unprocessed} neue Anfrage(n) warten noch auf die KI. Starten Sie oben „Posteingang verarbeiten“ — danach
          landen sie hier oder unter{" "}
          <Link href="/?queue=all" className="text-teal-700 underline">
            Alle
          </Link>
          .
        </p>
      )}
    </div>
  );
}

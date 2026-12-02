import { formatDateTime } from "@/domain/clock";
import { CHANNEL_LABELS, orderStatusLabel } from "@/domain/labels";
import type { Ticket } from "@/domain/types";

const euro = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });

/** "2025-06-11" → "11.06.2025" (date-only values, no time zone involved). */
function formatDay(day: string): string {
  const [y, m, d] = day.split("-");
  return d && m && y ? `${d}.${m}.${y}` : day;
}

export function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-md border border-zinc-200 bg-white">
      <h2 className="border-b border-zinc-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">
        {title}
      </h2>
      <div className="p-3 text-sm">{children}</div>
    </section>
  );
}

export function CustomerCard({ ticket }: { ticket: Ticket }) {
  const { customer, orders } = ticket;
  return (
    <Card title="Kunde & Bestellungen">
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        <dt className="text-zinc-500">Name</dt>
        <dd>{customer.name ?? <span className="text-zinc-400">unbekannt</span>}</dd>
        <dt className="text-zinc-500">E-Mail</dt>
        <dd className="break-all">
          {customer.email ?? <span className="text-red-700">keine — Antwort nicht möglich</span>}
        </dd>
        <dt className="text-zinc-500">Kunde seit</dt>
        <dd>{customer.customerSince ? formatDay(customer.customerSince) : <span className="text-zinc-400">—</span>}</dd>
        <dt className="text-zinc-500">Kanal</dt>
        <dd>{CHANNEL_LABELS[ticket.channel]}</dd>
      </dl>

      <h3 className="mb-1 mt-3 text-xs font-medium text-zinc-500">Bestellungen ({orders.length})</h3>
      {orders.length === 0 ? (
        <p className="text-zinc-400">Keine Bestellungen zugeordnet.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {orders.map((o) => (
            <li key={o.orderId} className="rounded border border-zinc-100 bg-zinc-50 p-2">
              <div className="flex justify-between gap-2">
                <span className="font-mono text-xs">{o.orderId}</span>
                <span className="text-xs text-zinc-500">{formatDay(o.date)}</span>
              </div>
              <div className="text-zinc-800">{o.items.join(", ") || "—"}</div>
              <div className="flex justify-between text-xs">
                <span className="font-medium text-zinc-700">{orderStatusLabel(o.status)}</span>
                <span className="tabular-nums text-zinc-600">{euro.format(o.totalEur)}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function AnalysisCard() {
  return (
    <Card title="KI-Analyse">
      <p className="text-zinc-400">Noch keine KI-Analyse vorhanden.</p>
    </Card>
  );
}

export function AuditCard({ ticket }: { ticket: Ticket }) {
  return (
    <Card title="Verlauf">
      <ol className="flex flex-col gap-2">
        {ticket.audit.map((event, i) => (
          <li key={i} className="border-l-2 border-zinc-200 pl-2">
            <div className="text-xs text-zinc-500">
              {formatDateTime(event.at)} · {event.actor}
            </div>
            <div className="text-zinc-800">{event.action}</div>
            {event.detail && <div className="whitespace-pre-wrap text-xs text-zinc-600">{event.detail}</div>}
          </li>
        ))}
      </ol>
    </Card>
  );
}

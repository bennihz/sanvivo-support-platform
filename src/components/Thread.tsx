import { formatDateTime } from "@/domain/clock";
import type { Message, Note, Ticket } from "@/domain/types";

type Item = { kind: "message"; at: string; message: Message } | { kind: "note"; at: string; note: Note };

const OUT_LABEL: Record<Message["authorType"], string> = {
  customer: "Kunde",
  ai: "KI-Antwort",
  template: "Automatische Eingangsbestätigung",
  staff: "Antwort",
};

/** Conversation (customer messages, our replies, internal notes) in time order + legacy replies. */
export function Thread({ ticket }: { ticket: Ticket }) {
  const items: Item[] = [
    ...ticket.messages.map((m): Item => ({ kind: "message", at: m.at, message: m })),
    ...ticket.notes.map((n): Item => ({ kind: "note", at: n.at, note: n })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  return (
    <div className="flex flex-col gap-3">
      {items.length === 0 && (
        <p className="rounded border border-dashed border-zinc-300 p-4 text-sm text-zinc-500">
          Diese Anfrage enthält keine Kundennachricht.
        </p>
      )}
      {items.map((item) =>
        item.kind === "note" ? (
          <NoteBubble key={item.note.id} note={item.note} />
        ) : (
          <MessageBubble key={item.message.id} message={item.message} fallbackAuthor={ticket.customer.name} />
        ),
      )}
      <LegacyReplies ticket={ticket} />
    </div>
  );
}

function MessageBubble({ message, fallbackAuthor }: { message: Message; fallbackAuthor: string | null }) {
  const incoming = message.direction === "in";
  const tone = incoming
    ? "border-zinc-200 bg-white"
    : message.authorType === "template"
      ? "border-zinc-200 bg-zinc-100"
      : "border-teal-200 bg-teal-50";
  const who = incoming
    ? (message.author ?? fallbackAuthor ?? "Unbekannt")
    : `${OUT_LABEL[message.authorType]}${message.author && message.authorType !== "template" ? ` · ${message.author}` : ""}`;
  return (
    <article className={`rounded-md border p-3 ${tone} ${incoming ? "mr-10" : "ml-10"}`}>
      <header className="mb-1 flex justify-between gap-2 text-xs text-zinc-500">
        <span className="font-medium text-zinc-700">{who}</span>
        <time>{formatDateTime(message.at)}</time>
      </header>
      <p className="whitespace-pre-wrap break-words text-sm text-zinc-900">{message.text}</p>
    </article>
  );
}

function NoteBubble({ note }: { note: Note }) {
  return (
    <article className="rounded-md border border-yellow-200 bg-yellow-50 p-3">
      <header className="mb-1 flex justify-between gap-2 text-xs text-yellow-800">
        <span className="font-medium">Interne Notiz · {note.author}</span>
        <time>{formatDateTime(note.at)}</time>
      </header>
      <p className="whitespace-pre-wrap break-words text-sm text-zinc-900">{note.text}</p>
    </article>
  );
}

function LegacyReplies({ ticket }: { ticket: Ticket }) {
  if (ticket.legacyReplies.length === 0) return null;
  const withViolations = ticket.legacyReplies.filter((r) => r.violations.length > 0).length;
  return (
    <details open={withViolations > 0} className="rounded-md border border-zinc-200 bg-white">
      <summary className="cursor-pointer select-none px-3 py-2 text-xs text-zinc-600">
        Altsystem-Antworten (bereits versendet) · {ticket.legacyReplies.length}
        {withViolations > 0 && <span className="ml-2 font-medium text-red-700">{withViolations} mit Verstößen</span>}
      </summary>
      <div className="flex flex-col gap-2 border-t border-zinc-100 p-3">
        <p className="text-xs text-zinc-500">
          Diese Antworten hat der frühere Bot bereits an den Kunden geschickt. Sie sind nicht Teil unserer Bearbeitung.
        </p>
        {ticket.legacyReplies.map((reply, i) => (
          <article key={i} className="rounded border border-zinc-200 bg-zinc-50 p-3">
            <header className="mb-1 flex justify-between gap-2 text-xs text-zinc-500">
              <span>{reply.author ?? "Altsystem"}</span>
              <time>{formatDateTime(reply.at)}</time>
            </header>
            {reply.violations.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-1">
                {reply.violations.map((v, j) => (
                  <span
                    key={j}
                    title={`„${v.excerpt}“`}
                    className="cursor-help rounded bg-red-100 px-1.5 py-0.5 text-[11px] font-medium text-red-800"
                  >
                    {v.label}
                  </span>
                ))}
              </div>
            )}
            <p className="whitespace-pre-wrap break-words text-sm text-zinc-700">{reply.text}</p>
          </article>
        ))}
      </div>
    </details>
  );
}

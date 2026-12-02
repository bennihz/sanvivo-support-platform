import { z } from "zod";
import { analyze, applyOutcome } from "@/agent/pipeline";
import { findClusters } from "@/domain/patterns";
import { applyFilter, inboxStats, inQueue, QUEUE_KEYS, queueCounts, sortTickets, toRow } from "@/domain/queues";
import { CATEGORIES, TEAMS } from "@/domain/types";
import { db } from "@/store/db";
import { currentStaff, errorResponse, parseJson, ticketDetail } from "../http";

const Query = z.object({
  q: z.string().max(200).optional(),
  queue: z.enum(QUEUE_KEYS).default("all"),
  team: z.enum(TEAMS).optional(),
  category: z.enum(CATEGORIES).optional(),
});

/** GET /api/tickets?q&queue&team&category → rows (sorted), counts per queue, stats. */
export async function GET(request: Request) {
  const params = Object.fromEntries(new URL(request.url).searchParams);
  // Empty values from the UI ("team=") mean "no filter".
  for (const key of Object.keys(params)) if (params[key] === "") delete params[key];
  const parsed = Query.safeParse(params);
  if (!parsed.success) return errorResponse(400, "Ungültiger Filter.");
  const { q, queue, team, category } = parsed.data;

  const staffId = currentStaff(request)?.id ?? null;
  const now = db.now();
  const all = db.listTickets();
  const filtered = applyFilter(all, { q, team, category });
  const rows = sortTickets(filtered.filter((t) => inQueue(t, queue, staffId))).map((t) => toRow(t, now));

  return Response.json({
    now: now.toISOString(),
    rows,
    counts: queueCounts(filtered, staffId),
    stats: inboxStats(all, now),
    // REK-6: possible batch problems across tickets (always over ALL tickets, not the filtered view).
    clusters: findClusters(all, now).map((c) => ({ product: c.product, count: c.incidents.length, ticketIds: c.ticketIds })),
    // Unprocessed tickets, oldest first — the inbox's "process" button works through these.
    newIds: all
      .filter((t) => t.status === "NEU")
      .sort((a, b) => a.receivedAt.localeCompare(b.receivedAt))
      .map((t) => t.id),
  });
}

const optionalText = z
  .string()
  .max(200)
  .nullish()
  .transform((v) => v?.trim() || null);

const NewInquiry = z.object({
  channel: z.enum(["email", "chat"]),
  subject: z.string().max(200),
  text: z.string().max(10_000),
  email: optionalText,
  name: optionalText,
});

/** POST /api/tickets — simulator: create an inquiry, run the agent, return the result. */
export async function POST(request: Request) {
  const parsed = await parseJson(request, NewInquiry);
  if (!parsed.ok) return parsed.response;
  const input = parsed.data;
  if (input.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) {
    return errorResponse(400, "Ungültige E-Mail-Adresse.");
  }
  if (!input.subject.trim() && !input.text.trim()) {
    return errorResponse(400, "Bitte Betreff oder Nachricht angeben.");
  }

  const created = db.createInquiry(input);
  const outcome = await analyze(created, { now: db.now() });
  const ticket = applyOutcome(db, created.id, outcome) ?? created;
  return Response.json(ticketDetail(ticket, currentStaff(request)), { status: 201 });
}

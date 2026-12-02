import { z } from "zod";
import { applyFilter, inboxStats, inQueue, QUEUE_KEYS, queueCounts, sortTickets, toRow } from "@/domain/queues";
import { CATEGORIES, TEAMS } from "@/domain/types";
import { db } from "@/store/db";
import { currentStaff, errorResponse } from "../http";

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
  });
}

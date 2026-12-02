import { analyze, applyOutcome } from "@/agent/pipeline";
import { db } from "@/store/db";
import { currentStaff, errorResponse, ticketDetail } from "../../../http";

/**
 * POST /api/tickets/[id]/triage — run the agent on one ticket.
 * Changes the status only while the ticket is NEU; otherwise refreshes the analysis.
 * Never fails because of the AI: errors become an escalation with ai_unavailable.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ticket = db.getTicket(id);
  if (!ticket) return errorResponse(404, `Ticket ${id} nicht gefunden.`);
  const outcome = await analyze(ticket, { now: db.now() });
  const updated = applyOutcome(db, id, outcome) ?? ticket;
  return Response.json(ticketDetail(updated, currentStaff(request)));
}

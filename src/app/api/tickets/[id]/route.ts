import { db } from "@/store/db";
import { currentStaff, errorResponse, ticketDetail } from "../../http";

/** GET /api/tickets/[id] → ticket + SLA + allowed/blocked actions for the current staff member. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ticket = db.getTicket(id);
  if (!ticket) return errorResponse(404, `Ticket ${id} nicht gefunden.`);
  return Response.json(ticketDetail(ticket, currentStaff(request)));
}

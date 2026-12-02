import { z } from "zod";
import { signReply } from "@/domain/reply";
import type { ActorRef, TransitionPayload } from "@/domain/status";
import { TEAMS, type Status } from "@/domain/types";
import { db } from "@/store/db";
import { currentStaff, errorResponse, NO_STAFF, parseJson, ticketDetail } from "../../../http";

const text = z.string().max(20_000);

const Action = z.discriminatedUnion("type", [
  z.object({ type: z.literal("take_over") }),
  z.object({ type: z.literal("escalate"), team: z.enum(TEAMS), reason: text }),
  z.object({ type: z.literal("reply"), text, then: z.enum(["close", "wait"]) }),
  z.object({ type: z.literal("close"), note: text }),
  z.object({ type: z.literal("reopen"), reason: text }),
  z.object({ type: z.literal("note"), text }),
]);

/**
 * POST /api/tickets/[id]/actions — every status change goes through canTransition
 * (inside db.transition); each action writes exactly one audit event.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const staff = currentStaff(request);
  if (!staff) return errorResponse(401, NO_STAFF);
  const parsed = await parseJson(request, Action);
  if (!parsed.ok) return parsed.response;
  const action = parsed.data;

  const ticket = db.getTicket(id);
  if (!ticket) return errorResponse(404, `Ticket ${id} nicht gefunden.`);

  if (action.type === "note") {
    if (!action.text.trim()) return errorResponse(400, "Die Notiz ist leer.");
    const updated = db.addNote(id, staff.name, action.text);
    return Response.json(ticketDetail(updated!, staff));
  }

  let to: Status;
  let payload: TransitionPayload;
  switch (action.type) {
    case "take_over":
      to = "IN_BEARBEITUNG";
      payload = {};
      break;
    case "escalate":
      to = "ESKALIERT";
      payload = { team: action.team, reason: action.reason };
      break;
    case "reply":
      // Check before signing — the signature alone would make an empty reply look filled.
      if (!action.text.trim()) return errorResponse(400, "Der Antworttext fehlt.");
      to = action.then === "close" ? "ABGESCHLOSSEN" : "WARTET_AUF_KUNDE";
      payload = { reply: signReply(action.text, staff, ticket.triage?.language ?? "de") };
      break;
    case "close":
      to = "ABGESCHLOSSEN";
      payload = { resolutionNote: action.note };
      break;
    case "reopen":
      to = "IN_BEARBEITUNG";
      payload = { reason: action.reason };
      break;
  }

  const actor: ActorRef = { kind: "staff", staff };
  const result = db.transition(id, to, actor, payload);
  if (!result.ok) return errorResponse(409, result.reason);
  return Response.json(ticketDetail(result.ticket, staff));
}

/**
 * Shared helpers for the route handlers: JSON responses with German errors,
 * the acting staff member from `x-staff-id`, and the ticket detail payload.
 */
import type { z } from "zod";
import { ruleTexts } from "@/agent/policies";
import { slaState, type SlaState } from "@/domain/sla";
import { findStaff } from "@/domain/staff";
import { allowedActions, blockedActions, type AllowedAction, type BlockedAction } from "@/domain/status";
import type { Staff, Ticket } from "@/domain/types";
import { db } from "@/store/db";

export function errorResponse(status: number, message: string): Response {
  return Response.json({ error: message }, { status });
}

/** No auth in this demo: the header switcher sends the staff id. */
export function currentStaff(request: Request): Staff | null {
  return findStaff(request.headers.get("x-staff-id"));
}

export const NO_STAFF = "Bitte oben rechts auswählen, wer Sie sind.";

export async function parseJson<T>(
  request: Request,
  schema: z.ZodType<T>,
): Promise<{ ok: true; data: T } | { ok: false; response: Response }> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { ok: false, response: errorResponse(400, "Ungültige Anfrage: kein gültiges JSON.") };
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => i.path.join(".") || "Eingabe").join(", ");
    return { ok: false, response: errorResponse(400, `Ungültige Eingabe: ${fields}.`) };
  }
  return { ok: true, data: parsed.data };
}

export interface TicketDetail {
  now: string;
  ticket: Ticket;
  sla: SlaState;
  allowedActions: AllowedAction[];
  blockedActions: BlockedAction[];
  /** id → text of platform rules and policies, for the policy chips. */
  rules: Record<string, string>;
}

export function ticketDetail(ticket: Ticket, staff: Staff | null): TicketDetail {
  const now = db.now();
  return {
    now: now.toISOString(),
    ticket,
    sla: slaState(ticket, now),
    allowedActions: staff ? allowedActions(ticket, staff) : [],
    blockedActions: staff ? blockedActions(ticket, staff) : [],
    rules: ruleTexts(),
  };
}

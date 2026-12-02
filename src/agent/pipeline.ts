/**
 * The agent pipeline:
 *   precheck → redact → LLM (proposal) → guards → decide (code has the final word)
 *
 * analyze() is pure (no writes) and NEVER throws: any failure becomes an
 * escalation with flag ai_unavailable. applyOutcome() persists the result and
 * changes the status only if the ticket is still NEU — the AI never acts after a human.
 */
import { applyTransition, type ActorRef, type TransitionPayload } from "../domain/status";
import type { Ticket } from "../domain/types";
import type { Repository } from "../store/db";
import { decide, type Outcome } from "./decide";
import { guardContextFor, runGuards } from "./guards";
import { buildPrompt, callOpenAi, cleanDraft, describeLlmError, LlmTriageSchema, type LlmCaller, type LlmTriage } from "./llm";
import { loadPolicies, SYS_RULES, type Rule } from "./policies";
import { customerText, precheck, type PrecheckResult } from "./precheck";
import { redact } from "./redact";

export interface AnalyzeOptions {
  now: Date;
  policies?: Rule[];
  llm?: LlmCaller;
}

export async function analyze(ticket: Ticket, options: AnalyzeOptions): Promise<Outcome> {
  const analyzedAt = options.now.toISOString();
  let pre: PrecheckResult = { flags: [], escalation: null, category: null, skipLlm: true, reasons: [] };
  try {
    pre = precheck(ticket);
    const sensitive = redact(`${ticket.subject}\n${customerText(ticket)}`).sensitive;

    if (pre.skipLlm) {
      return decide({ ticket, pre, llm: null, llmError: null, violations: [], sensitive, model: null, analyzedAt });
    }

    const policies = options.policies ?? loadPolicies();
    const knownRuleIds = new Set([...SYS_RULES, ...policies].map((r) => r.id));
    const prompt = buildPrompt(ticket, policies, options.now, pre.flags);
    let llm: LlmTriage | null = null;
    let llmError: string | null = null;
    let model: string | null = null;
    try {
      const result = await (options.llm ?? callOpenAi)(prompt);
      model = result.model;
      const parsed = LlmTriageSchema.parse(result.raw);
      llm = {
        ...parsed,
        draftReply: cleanDraft(parsed.draftReply, ticket.customer.name),
        // Only cite rules that exist — the model occasionally invents IDs.
        policyRefs: [...new Set(parsed.policyRefs.filter((id) => knownRuleIds.has(id)))],
      };
    } catch (err) {
      llmError = describeLlmError(err);
    }

    const violations = llm ? runGuards(llm.draftReply, guardContextFor(ticket, prompt.instructionText, llm.language)) : [];
    return decide({ ticket, pre, llm, llmError, violations, sensitive, model, analyzedAt });
  } catch (err) {
    // Bug in our own code: still never crash, never auto-send.
    console.error("[agent] analyze failed:", err);
    return decide({
      ticket,
      pre: { ...pre, skipLlm: true },
      llm: null,
      llmError: `Interner Fehler bei der Analyse: ${describeLlmError(err)}`,
      violations: [],
      sensitive: false,
      model: null,
      analyzedAt,
    });
  }
}

const DECISION_LABELS = { auto_reply: "Auto-Antwort", draft_for_approval: "Entwurf zur Freigabe", escalate: "Eskalation" } as const;

/**
 * Persists an outcome. Re-reads the ticket: only a NEU ticket changes status;
 * otherwise only the analysis is refreshed. Every step gets an audit event.
 */
export function applyOutcome(repo: Repository, id: string, outcome: Outcome): Ticket | null {
  const at = repo.now().toISOString();
  const actor: ActorRef = { kind: outcome.actor };
  const actorName = outcome.actor === "ai" ? "KI" : "System";
  const t = outcome.triage;

  return repo.updateTicket(id, (current) => {
    const analysisAudit = {
      at,
      actor: actorName,
      action: current.status === "NEU" ? "KI-Analyse" : "KI-Analyse aktualisiert",
      detail: [
        t.proposedDecision ? `Vorschlag: ${DECISION_LABELS[t.proposedDecision]}` : null,
        `Entscheidung: ${DECISION_LABELS[t.decision]}`,
        t.model ? `Modell: ${t.model}` : null,
        t.error ? `Fehler: ${t.error}` : null,
        current.status === "NEU" ? null : "Status unverändert — ein Mensch hat bereits übernommen.",
      ]
        .filter(Boolean)
        .join(" · "),
    };

    if (current.status !== "NEU") {
      return { ...current, triage: t, audit: [...current.audit, analysisAudit], updatedAt: at };
    }

    const base: Ticket = {
      ...current,
      triage: t,
      flags: outcome.flags,
      category: outcome.category,
      priority: outcome.priority,
      team: outcome.team,
      audit: [...current.audit, analysisAudit],
      updatedAt: at,
    };

    const payload: TransitionPayload =
      outcome.status === "ESKALIERT"
        ? { team: outcome.team, reason: outcome.escalationReason ?? "Eskalation durch die KI-Prüfung." }
        : outcome.status === "KI_ENTWURF"
          ? { draft: t.draftReply ?? "" }
          : { reply: outcome.autoReply ?? "" };

    let result = applyTransition(base, outcome.status, actor, payload, at, () => crypto.randomUUID());
    if (!result.ok) {
      // Should not happen; fall back to the safest state instead of leaving the ticket untouched.
      result = applyTransition(
        base,
        "ESKALIERT",
        { kind: "system" },
        { team: "support", reason: `Automatische Verarbeitung fehlgeschlagen: ${result.reason}` },
        at,
        () => crypto.randomUUID(),
      );
      if (!result.ok) return base;
    }

    const next = result.ticket;
    if (outcome.acknowledgment && next.status === "ESKALIERT") {
      next.messages = [
        ...next.messages,
        {
          id: crypto.randomUUID(),
          direction: "out",
          authorType: "template",
          author: "Sanvivo (automatisch)",
          text: outcome.acknowledgment,
          at,
        },
      ];
      next.audit = [...next.audit, { at, actor: "System", action: "Automatische Eingangsbestätigung gesendet" }];
    }
    return next;
  });
}

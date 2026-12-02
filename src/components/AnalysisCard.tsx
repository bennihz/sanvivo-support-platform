"use client";
import { useState } from "react";
import { formatDateTime } from "@/domain/clock";
import { CATEGORY_LABELS, PRIORITY_LABELS, TEAM_LABELS } from "@/domain/labels";
import type { Decision, Triage } from "@/domain/types";
import { FlagList } from "./badges";
import { Card } from "./Sidebar";

const DECISION: Record<Decision, { label: string; tone: string }> = {
  auto_reply: { label: "Automatisch beantwortet", tone: "bg-teal-700 text-white" },
  draft_for_approval: { label: "Entwurf zur Freigabe", tone: "bg-teal-100 text-teal-900" },
  escalate: { label: "Eskaliert an Menschen", tone: "bg-amber-100 text-amber-900" },
};

interface Props {
  triage: Triage | null;
  rules: Record<string, string>;
  busy: boolean;
  onAnalyze: () => void;
}

/** Explainable AI result: what the LLM proposed, what code decided and why. */
export function AnalysisCard({ triage, rules, busy, onAnalyze }: Props) {
  const [checked, setChecked] = useState<Set<number>>(new Set());

  if (!triage) {
    return (
      <Card title="KI-Analyse">
        <p className="text-zinc-500">Noch nicht analysiert.</p>
        <button
          onClick={onAnalyze}
          disabled={busy}
          className="mt-2 rounded border border-teal-700 px-3 py-1 text-sm text-teal-800 hover:bg-teal-50 disabled:opacity-50"
        >
          {busy ? "Analysiere …" : "Jetzt analysieren"}
        </button>
      </Card>
    );
  }

  const section = "mt-3 mb-1 text-xs font-medium text-zinc-500";
  const decision = DECISION[triage.decision];

  return (
    <Card title="KI-Analyse">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded px-2 py-0.5 text-xs font-medium ${decision.tone}`}>{decision.label}</span>
        {triage.proposedDecision && triage.proposedDecision !== triage.decision && (
          <span className="text-xs text-zinc-500">KI-Vorschlag war: {DECISION[triage.proposedDecision].label}</span>
        )}
      </div>

      {triage.error && (
        <p className="mt-2 rounded bg-red-50 p-2 text-xs text-red-800">KI nicht verfügbar: {triage.error}</p>
      )}

      <p className="mt-2 text-zinc-800">{triage.summary}</p>

      <p className="mt-2 text-xs text-zinc-500">
        {triage.category ? CATEGORY_LABELS[triage.category] : "Keine Kategorie"} · {TEAM_LABELS[triage.team]} ·{" "}
        Priorität {PRIORITY_LABELS[triage.priority]}
        {triage.language !== "de" && ` · Sprache: ${triage.language === "en" ? "Englisch" : "andere"}`}
      </p>

      {triage.overrides.length > 0 && (
        <>
          <h3 className={section}>Code-Entscheidung (strenger als der KI-Vorschlag)</h3>
          <ul className="list-disc space-y-0.5 pl-4 text-xs text-amber-900">
            {triage.overrides.map((o, i) => (
              <li key={i}>{o}</li>
            ))}
          </ul>
        </>
      )}

      {triage.violations.length > 0 && (
        <>
          <h3 className={section}>Regelverstöße im Entwurf</h3>
          <ul className="space-y-1">
            {triage.violations.map((v, i) => (
              <li key={i} className="rounded bg-red-50 px-2 py-1 text-xs text-red-800">
                <span className="font-medium">{v.label}:</span> „{v.excerpt}“
              </li>
            ))}
          </ul>
        </>
      )}

      {triage.flags.length > 0 && (
        <>
          <h3 className={section}>Hinweise</h3>
          <FlagList flags={triage.flags} long />
        </>
      )}

      {triage.reasons.length > 0 && (
        <>
          <h3 className={section}>Begründung</h3>
          <ul className="list-disc space-y-0.5 pl-4 text-xs text-zinc-700">
            {triage.reasons.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </>
      )}

      {triage.intents.length > 0 && (
        <>
          <h3 className={section}>Anliegen ({triage.intents.length})</h3>
          <ol className="list-decimal space-y-0.5 pl-4 text-xs text-zinc-700">
            {triage.intents.map((intent, i) => (
              <li key={i}>{intent}</li>
            ))}
          </ol>
        </>
      )}

      {triage.internalActions.length > 0 && (
        <>
          <h3 className={section}>Interne Aufgaben</h3>
          <ul className="space-y-1">
            {triage.internalActions.map((action, i) => (
              <li key={i}>
                <label className="flex cursor-pointer items-start gap-2 text-xs text-zinc-800">
                  <input
                    type="checkbox"
                    checked={checked.has(i)}
                    onChange={() =>
                      setChecked((prev) => {
                        const next = new Set(prev);
                        if (next.has(i)) next.delete(i);
                        else next.add(i);
                        return next;
                      })
                    }
                    className="mt-0.5"
                  />
                  <span className={checked.has(i) ? "text-zinc-400 line-through" : ""}>{action}</span>
                </label>
              </li>
            ))}
          </ul>
        </>
      )}

      {triage.affectedProducts.length > 0 && (
        <>
          <h3 className={section}>Betroffene Produkte</h3>
          <p className="text-xs text-zinc-700">{triage.affectedProducts.join(", ")}</p>
        </>
      )}

      {triage.policyRefs.length > 0 && (
        <>
          <h3 className={section}>Richtlinien</h3>
          <div className="flex flex-wrap gap-1">
            {triage.policyRefs.map((id) => (
              <span
                key={id}
                title={rules[id] ?? "Unbekannte Regel-ID"}
                className={`cursor-help rounded px-1.5 py-0.5 font-mono text-[11px] ring-1 ${
                  rules[id] ? "bg-zinc-50 text-zinc-700 ring-zinc-200" : "bg-red-50 text-red-700 ring-red-200"
                }`}
              >
                {id}
              </span>
            ))}
          </div>
        </>
      )}

      <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-2 text-[11px] text-zinc-400">
        <span>
          {triage.confidence !== null && `Konfidenz ${Math.round(triage.confidence * 100)} % · `}
          {triage.model ?? "ohne Modell"} · {formatDateTime(triage.analyzedAt)}
        </span>
        <button onClick={onAnalyze} disabled={busy} className="text-teal-700 hover:underline disabled:opacity-50">
          Erneut analysieren
        </button>
      </div>
    </Card>
  );
}

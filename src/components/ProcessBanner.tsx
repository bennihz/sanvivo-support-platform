"use client";
import { useState } from "react";
import { api, notifyDataChanged, useStaff } from "./client";
import { useToast } from "./Toasts";

const CONCURRENCY = 3;

/**
 * First-run banner: unprocessed (NEU) tickets + the button that runs the agent on them.
 * Runs client-side with 3 parallel requests so progress is visible ticket by ticket.
 */
export function ProcessBanner({ newIds, onProgress }: { newIds: string[]; onProgress: () => void }) {
  const staff = useStaff();
  const toast = useToast();
  const [progress, setProgress] = useState<{ done: number; failed: number; total: number } | null>(null);

  async function run() {
    const ids = [...newIds];
    let next = 0;
    let done = 0;
    let failed = 0;
    setProgress({ done, failed, total: ids.length });

    async function worker() {
      while (next < ids.length) {
        const id = ids[next++];
        try {
          await api(`/api/tickets/${encodeURIComponent(id)}/triage`, staff, { method: "POST" });
        } catch {
          failed++;
        }
        done++;
        setProgress({ done, failed, total: ids.length });
        onProgress();
      }
    }
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, ids.length) }, worker));

    toast(
      failed > 0 ? `${done - failed} verarbeitet, ${failed} fehlgeschlagen.` : `${done} Anfragen verarbeitet.`,
      failed > 0 ? "error" : "ok",
    );
    setProgress(null);
    notifyDataChanged();
  }

  const running = progress !== null;
  const percent = running && progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-teal-200 bg-teal-50 px-4 py-3 text-sm">
      <div className="text-teal-900">
        <span className="font-semibold">{newIds.length} neue Anfragen</span> – noch nicht von der KI verarbeitet.
        <span className="ml-1 text-teal-800/80">
          Die KI sortiert, prüft auf Risiken und entwirft Antworten; heikle Fälle gehen an Menschen.
        </span>
      </div>
      <div className="ml-auto flex items-center gap-3">
        {running && (
          <div className="flex items-center gap-2 text-xs text-teal-900">
            <div className="h-2 w-40 overflow-hidden rounded bg-teal-100">
              <div className="h-full bg-teal-700 transition-all" style={{ width: `${percent}%` }} />
            </div>
            {progress.done}/{progress.total}
            {progress.failed > 0 && <span className="text-red-700">({progress.failed} Fehler)</span>}
          </div>
        )}
        <button
          onClick={run}
          disabled={running}
          className="rounded bg-teal-700 px-3 py-1.5 font-medium text-white hover:bg-teal-800 disabled:opacity-60"
        >
          {running ? "Verarbeite …" : `Posteingang verarbeiten (${newIds.length} neu)`}
        </button>
      </div>
    </div>
  );
}

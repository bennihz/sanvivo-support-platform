import { FLAG_LABELS, FLAG_SHORT, PRIORITY_LABELS, STATUS_LABELS } from "@/domain/labels";
import type { Flag, Priority, Status } from "@/domain/types";

const PRIORITY_DOT: Record<Priority, string> = {
  kritisch: "bg-red-600",
  hoch: "bg-orange-500",
  normal: "bg-zinc-400",
  niedrig: "bg-zinc-200 ring-1 ring-zinc-300",
};

export function PriorityDot({ priority }: { priority: Priority }) {
  return (
    <span
      title={`Priorität: ${PRIORITY_LABELS[priority]}`}
      className={`inline-block h-2.5 w-2.5 rounded-full ${PRIORITY_DOT[priority]}`}
    />
  );
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  const tone =
    priority === "kritisch"
      ? "bg-red-50 text-red-700 ring-red-200"
      : priority === "hoch"
        ? "bg-orange-50 text-orange-700 ring-orange-200"
        : "bg-zinc-50 text-zinc-600 ring-zinc-200";
  return <span className={`rounded px-1.5 py-0.5 text-xs ring-1 ${tone}`}>{PRIORITY_LABELS[priority]}</span>;
}

const STATUS_TONE: Record<Status, string> = {
  NEU: "bg-zinc-100 text-zinc-700",
  KI_ENTWURF: "bg-teal-50 text-teal-800",
  ESKALIERT: "bg-amber-50 text-amber-800",
  IN_BEARBEITUNG: "bg-sky-50 text-sky-800",
  WARTET_AUF_KUNDE: "bg-violet-50 text-violet-800",
  ABGESCHLOSSEN: "bg-zinc-50 text-zinc-500",
};

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span className={`whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-medium ${STATUS_TONE[status]}`}>
      {STATUS_LABELS[status]}
    </span>
  );
}

const RED_FLAGS: Flag[] = ["medical_question", "health_risk", "prompt_injection", "correction_needed"];
const ORANGE_FLAGS: Flag[] = ["therapy_interruption", "repeat_contact", "product_defect", "complaint"];

export function FlagChip({ flag, long = false }: { flag: Flag; long?: boolean }) {
  const tone = RED_FLAGS.includes(flag)
    ? "bg-red-50 text-red-700 ring-red-200"
    : ORANGE_FLAGS.includes(flag)
      ? "bg-orange-50 text-orange-700 ring-orange-200"
      : "bg-zinc-50 text-zinc-600 ring-zinc-200";
  const { label, tooltip } = FLAG_LABELS[flag];
  return (
    <span title={`${label}: ${tooltip}`} className={`cursor-help whitespace-nowrap rounded px-1 py-0.5 text-[11px] ring-1 ${tone}`}>
      {long ? label : FLAG_SHORT[flag]}
    </span>
  );
}

export function FlagList({ flags, long = false }: { flags: Flag[]; long?: boolean }) {
  if (flags.length === 0) return null;
  return (
    <span className="flex flex-wrap gap-1">
      {flags.map((f) => (
        <FlagChip key={f} flag={f} long={long} />
      ))}
    </span>
  );
}

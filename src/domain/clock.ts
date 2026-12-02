/**
 * Simulated clock. The dataset is historic (March 2026), so "now" starts at
 * SIM_START on the first run and then advances with real time:
 *   now = SIM_START + (realNow − firstRunAt)
 * firstRunAt is persisted in the db meta, so ages/SLAs stay stable across restarts.
 */

export const SIM_START = "2026-03-09T09:00:00+01:00";
export const TIME_ZONE = "Europe/Berlin";

export function simulatedNow(firstRunAt: string, realNow: Date = new Date()): Date {
  const elapsed = Math.max(0, realNow.getTime() - Date.parse(firstRunAt));
  return new Date(Date.parse(SIM_START) + elapsed);
}

/** Offset of Europe/Berlin from UTC in minutes at the given instant (60 in winter, 120 in summer). */
function berlinOffsetMinutes(utcMs: number): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, timeZoneName: "longOffset" })
    .formatToParts(new Date(utcMs));
  const name = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT+01:00"; // e.g. "GMT+01:00"
  const match = /GMT([+-])(\d{2}):(\d{2})/.exec(name);
  if (!match) return 0; // "GMT" exactly = UTC
  const sign = match[1] === "-" ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3]));
}

/**
 * Source timestamps have no offset ("2026-03-07T09:12:00") and mean Berlin local time.
 * Returns ISO UTC. Strings that already carry an offset or "Z" are taken as-is.
 */
export function berlinLocalToIso(value: string): string {
  if (/(Z|[+-]\d{2}:?\d{2})$/i.test(value)) return new Date(value).toISOString();
  const asIfUtc = Date.parse(`${value}Z`);
  if (Number.isNaN(asIfUtc)) throw new Error(`Ungültiger Zeitstempel: ${value}`);
  // Guess with the offset at that instant, then correct once (matters only around DST switches).
  let utc = asIfUtc - berlinOffsetMinutes(asIfUtc) * 60_000;
  utc = asIfUtc - berlinOffsetMinutes(utc) * 60_000;
  return new Date(utc).toISOString();
}

/** "07.03.2026, 09:12" in Berlin time. */
export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("de-DE", {
    timeZone: TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

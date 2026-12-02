import { describe, expect, it } from "vitest";
import { berlinLocalToIso, formatDateTime, SIM_START, simulatedNow } from "./clock";

describe("clock", () => {
  it("interprets offset-less source timestamps as Berlin time", () => {
    expect(berlinLocalToIso("2026-03-07T09:12:00")).toBe("2026-03-07T08:12:00.000Z"); // winter, +01:00
    expect(berlinLocalToIso("2026-07-01T12:00:00")).toBe("2026-07-01T10:00:00.000Z"); // summer, +02:00
    expect(berlinLocalToIso("2026-03-07T09:12:00+01:00")).toBe("2026-03-07T08:12:00.000Z");
  });

  it("starts at SIM_START on first run and advances with real time", () => {
    const firstRun = "2030-01-01T00:00:00.000Z";
    expect(simulatedNow(firstRun, new Date(firstRun)).toISOString()).toBe(new Date(SIM_START).toISOString());
    const later = new Date(Date.parse(firstRun) + 90 * 60_000);
    expect(simulatedNow(firstRun, later).toISOString()).toBe("2026-03-09T09:30:00.000Z");
  });

  it("formats in Berlin time", () => {
    expect(formatDateTime("2026-03-07T08:12:00.000Z")).toBe("07.03.2026, 09:12");
  });
});

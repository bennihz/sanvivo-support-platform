import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { findStaff } from "../domain/staff";
import { createRepository } from "./db";

const seedPath = path.join(__dirname, "../../data/inquiries.json");
const dirs: string[] = [];

function tempRepo(realNow?: () => Date) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sanvivo-db-"));
  dirs.push(dir);
  const dbPath = path.join(dir, "db.json");
  return { dbPath, repo: createRepository({ dbPath, seedPath, realNow }) };
}

afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

const lena = { kind: "staff" as const, staff: findStaff("lena")! };

describe("repository", () => {
  it("creates the db file from the seed on first access", () => {
    const { dbPath, repo } = tempRepo();
    expect(fs.existsSync(dbPath)).toBe(false);
    expect(repo.listTickets()).toHaveLength(21);
    expect(fs.existsSync(dbPath)).toBe(true);
    expect(fs.readdirSync(path.dirname(dbPath))).toEqual(["db.json"]); // no tmp file left behind
  });

  it("simulated clock starts at 09.03.2026 09:00 Berlin and advances with real time", () => {
    let real = new Date("2030-05-01T12:00:00Z");
    const { repo } = tempRepo(() => real);
    expect(repo.now().toISOString()).toBe("2026-03-09T08:00:00.000Z");
    real = new Date(real.getTime() + 10 * 60_000);
    expect(repo.now().toISOString()).toBe("2026-03-09T08:10:00.000Z");
  });

  it("persists transitions to disk with an audit event", () => {
    const { dbPath, repo } = tempRepo();
    const result = repo.transition("TKT-1012", "IN_BEARBEITUNG", lena);
    expect(result.ok).toBe(true);
    const onDisk = JSON.parse(fs.readFileSync(dbPath, "utf-8"));
    const ticket = onDisk.tickets.find((t: { id: string }) => t.id === "TKT-1012");
    expect(ticket.status).toBe("IN_BEARBEITUNG");
    expect(ticket.assignee).toBe("lena");
    expect(ticket.audit.at(-1).actor).toBe("Lena Hoffmann");
  });

  it("rejects forbidden transitions without writing", () => {
    const { repo } = tempRepo();
    const result = repo.transition("TKT-1012", "ABGESCHLOSSEN", lena, { reply: "x" });
    expect(result.ok).toBe(false);
    expect(repo.getTicket("TKT-1012")?.status).toBe("NEU");
    expect(repo.transition("TKT-0000", "IN_BEARBEITUNG", lena)).toEqual({ ok: false, reason: "Ticket nicht gefunden." });
  });

  it("returned tickets are copies — mutating them changes nothing", () => {
    const { repo } = tempRepo();
    const ticket = repo.getTicket("TKT-1001")!;
    ticket.status = "ABGESCHLOSSEN";
    expect(repo.getTicket("TKT-1001")?.status).toBe("NEU");
  });

  it("creates new inquiries and resetDemo restores the seed", () => {
    const { repo } = tempRepo();
    const created = repo.createInquiry({ channel: "email", subject: "Test", text: "Hallo", email: "r.soellner@web.de", name: null });
    expect(created.id).toBe("TKT-1022");
    expect(created.orders).toHaveLength(1);
    repo.addNote("TKT-1001", "Lena Hoffmann", "Notiz");
    expect(repo.listTickets()).toHaveLength(22);

    repo.resetDemo();
    expect(repo.listTickets()).toHaveLength(21);
    expect(repo.getTicket("TKT-1001")?.notes).toEqual([]);
  });

  it("recovers from a corrupt db file by backing it up and re-seeding", () => {
    const { dbPath, repo } = tempRepo();
    fs.writeFileSync(dbPath, "{ not json");
    expect(repo.listTickets()).toHaveLength(21);
    expect(fs.readdirSync(path.dirname(dbPath)).some((f) => f.startsWith("db.json.bak-"))).toBe(true);
  });
});

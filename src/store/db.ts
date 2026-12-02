/**
 * JSON file repository (.data/db.json, gitignored).
 *
 * - Created from data/inquiries.json on first access.
 * - Atomic writes: write a tmp file, then rename over the real one.
 * - Cached on globalThis so Next.js dev hot-reloads don't re-read or lose state.
 * - Synchronous fs on purpose: each operation completes without interleaving,
 *   so two requests can't overwrite each other's changes within one process.
 * - Callers get copies; the only way to change data is through these functions.
 *
 * Moving to Postgres later means re-implementing this interface, nothing else.
 */
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { SIM_START, simulatedNow } from "../domain/clock";
import { applyTransition, type ActorRef, type TransitionPayload, type TransitionResult } from "../domain/status";
import type { Status, Ticket } from "../domain/types";
import { buildNewTicket, seedTickets, type NewInquiry } from "./seed";

/** Bump when the stored Ticket shape changes — an outdated file is backed up and re-seeded. */
const SCHEMA_VERSION = 2;

interface DbFile {
  meta: {
    schemaVersion: number;
    firstRunAt: string; // real time of the first run — anchors the simulated clock
    seededAt: string;
  };
  tickets: Ticket[];
}

export interface RepositoryOptions {
  dbPath: string;
  seedPath: string;
  realNow?: () => Date; // injectable for tests
}

type Cache = Map<string, DbFile>;
const globalCache = globalThis as unknown as { __sanvivoDb?: Cache };

function cache(): Cache {
  globalCache.__sanvivoDb ??= new Map();
  return globalCache.__sanvivoDb;
}

function isDbFile(value: unknown): value is DbFile {
  const v = value as DbFile | null;
  return (
    typeof v === "object" &&
    v !== null &&
    v.meta?.schemaVersion === SCHEMA_VERSION &&
    typeof v.meta.firstRunAt === "string" &&
    Array.isArray(v.tickets)
  );
}

export function createRepository(options: RepositoryOptions) {
  const { dbPath, seedPath } = options;
  const realNow = options.realNow ?? (() => new Date());

  function persist(data: DbFile): void {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const tmp = `${dbPath}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf-8");
    fs.renameSync(tmp, dbPath);
    cache().set(dbPath, data);
  }

  function freshData(): DbFile {
    const raw: unknown = JSON.parse(fs.readFileSync(seedPath, "utf-8"));
    const firstRunAt = realNow().toISOString();
    // At first run the simulated clock reads exactly SIM_START.
    const importedAt = new Date(SIM_START).toISOString();
    return {
      meta: { schemaVersion: SCHEMA_VERSION, firstRunAt, seededAt: importedAt },
      tickets: seedTickets(raw, importedAt),
    };
  }

  function load(): DbFile {
    const cached = cache().get(dbPath);
    if (cached) return cached;

    if (fs.existsSync(dbPath)) {
      try {
        const parsed: unknown = JSON.parse(fs.readFileSync(dbPath, "utf-8"));
        if (isDbFile(parsed)) {
          cache().set(dbPath, parsed);
          return parsed;
        }
        console.warn(`[db] ${dbPath} has an outdated format — backing up and re-seeding.`);
      } catch {
        console.warn(`[db] ${dbPath} is unreadable — backing up and re-seeding.`);
      }
      fs.renameSync(dbPath, `${dbPath}.bak-${Date.now()}`);
    }
    const data = freshData();
    persist(data);
    return data;
  }

  function now(): Date {
    return simulatedNow(load().meta.firstRunAt, realNow());
  }

  function listTickets(): Ticket[] {
    return structuredClone(load().tickets);
  }

  function getTicket(id: string): Ticket | null {
    const ticket = load().tickets.find((t) => t.id === id);
    return ticket ? structuredClone(ticket) : null;
  }

  /** Read-modify-write of one ticket. `change` receives a copy and returns the new version. */
  function updateTicket(id: string, change: (ticket: Ticket) => Ticket): Ticket | null {
    const data = load();
    const index = data.tickets.findIndex((t) => t.id === id);
    if (index === -1) return null;
    const updated = change(structuredClone(data.tickets[index]));
    const tickets = [...data.tickets];
    tickets[index] = updated;
    persist({ ...data, tickets });
    return structuredClone(updated);
  }

  function transition(id: string, to: Status, actor: ActorRef, payload: TransitionPayload = {}): TransitionResult {
    const ticket = getTicket(id);
    if (!ticket) return { ok: false, reason: "Ticket nicht gefunden." };
    const result = applyTransition(ticket, to, actor, payload, now().toISOString(), randomUUID);
    if (!result.ok) return result;
    updateTicket(id, () => result.ticket);
    return result;
  }

  function addNote(id: string, author: string, text: string): Ticket | null {
    const at = now().toISOString();
    return updateTicket(id, (t) => ({
      ...t,
      notes: [...t.notes, { id: randomUUID(), at, author, text: text.trim() }],
      audit: [...t.audit, { at, actor: author, action: "Interne Notiz" }],
      updatedAt: at,
    }));
  }

  function createInquiry(input: NewInquiry): Ticket {
    const data = load();
    const ticket = buildNewTicket(input, data.tickets, now().toISOString());
    persist({ ...data, tickets: [...data.tickets, ticket] });
    return structuredClone(ticket);
  }

  /** Restores the seed and restarts the simulated clock at SIM_START. */
  function resetDemo(): void {
    persist(freshData());
  }

  return { now, listTickets, getTicket, updateTicket, transition, addNote, createInquiry, resetDemo };
}

export type Repository = ReturnType<typeof createRepository>;

/** The app's repository. Paths are relative to the project root (where `npm run dev` runs). */
export const db: Repository = createRepository({
  dbPath: path.join(process.cwd(), ".data", "db.json"),
  seedPath: path.join(process.cwd(), "data", "inquiries.json"),
});

/**
 * Cross-ticket alert (REK-6): "Häufen sich Mängel derselben Charge, ist die
 * Apothekenleitung unverzüglich zu informieren." No single-ticket agent can see
 * this — the platform can.
 *
 * Incidents = products a defect ticket's complaint is about (triage.affectedProducts)
 *           + items of orders with status "erstattet".
 * Grouped by product family (pack size stripped). ≥ 2 incidents in 30 days → alert.
 * We have no batch numbers in the data, so the product family is the closest proxy.
 */
import type { Ticket } from "./types";

export const CLUSTER_WINDOW_DAYS = 30;
export const CLUSTER_MIN_INCIDENTS = 2;

/** "Tilray THC25 10g" → "Tilray THC25", "Cannabis Kaupastillen 10 Stk" → "Cannabis Kaupastillen". */
export function productFamily(item: string): string {
  return item
    .trim()
    .replace(/\s*\d+(?:[.,]\d+)?\s*(?:g|gr|mg|ml|stk\.?|stück|st\.?)$/i, "")
    .trim();
}

export interface Incident {
  family: string;
  ticketId: string;
  at: string;
  source: "reklamation" | "erstattet";
  orderId?: string;
}

export interface Cluster {
  product: string;
  incidents: Incident[];
  ticketIds: string[];
}

export function collectIncidents(tickets: Ticket[]): Incident[] {
  const incidents: Incident[] = [];
  const seen = new Set<string>();
  const add = (incident: Incident, key: string) => {
    if (seen.has(key)) return;
    seen.add(key);
    incidents.push(incident);
  };

  for (const t of tickets) {
    // Only quality incidents (product_defect), and only the items the complaint is about —
    // never the whole order (multi-item orders) and never payment or delivery issues.
    const isDefect = t.flags.includes("product_defect");
    for (const product of isDefect ? (t.triage?.affectedProducts ?? []) : []) {
      const family = productFamily(product);
      if (family) add({ family, ticketId: t.id, at: t.receivedAt, source: "reklamation" }, `t|${t.id}|${family}`);
    }
    for (const o of t.orders) {
      if (o.status !== "erstattet") continue;
      for (const item of o.items) {
        const family = productFamily(item);
        // Same order can appear on several tickets of one customer: count it once.
        add({ family, ticketId: t.id, at: `${o.date}T12:00:00.000Z`, source: "erstattet", orderId: o.orderId }, `o|${o.orderId}|${family}`);
      }
    }
  }
  return incidents;
}

export function findClusters(tickets: Ticket[], now: Date): Cluster[] {
  const since = now.getTime() - CLUSTER_WINDOW_DAYS * 86_400_000;
  const byFamily = new Map<string, Incident[]>();
  for (const incident of collectIncidents(tickets)) {
    if (Date.parse(incident.at) < since || Date.parse(incident.at) > now.getTime()) continue;
    const key = incident.family.toLowerCase();
    byFamily.set(key, [...(byFamily.get(key) ?? []), incident]);
  }
  return [...byFamily.values()]
    .filter((list) => list.length >= CLUSTER_MIN_INCIDENTS)
    .map((list) => ({
      product: list[0].family,
      incidents: list,
      ticketIds: [...new Set(list.map((i) => i.ticketId))].sort(),
    }))
    .sort((a, b) => b.incidents.length - a.incidents.length);
}

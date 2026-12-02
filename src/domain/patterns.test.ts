import { describe, expect, it } from "vitest";
import { findClusters, productFamily } from "./patterns";
import { makeTicket } from "./testing";
import type { Order, Ticket, Triage } from "./types";

const now = new Date("2026-03-09T08:00:00.000Z");
const order = (o: Partial<Order>): Order => ({ orderId: "SV-1", date: "2026-03-01", items: [], totalEur: 1, status: "zugestellt", ...o });
const withAffected = (id: string, affected: string[], extra: Partial<Ticket> = {}) =>
  makeTicket({ id, receivedAt: "2026-03-08T10:00:00.000Z", flags: ["product_defect"], triage: { affectedProducts: affected } as Triage, ...extra });

describe("productFamily", () => {
  it("strips the pack size", () => {
    expect(productFamily("Tilray THC25 10g")).toBe("Tilray THC25");
    expect(productFamily("Tilray THC25 5g")).toBe("Tilray THC25");
    expect(productFamily("Pedanios 22/1 10g")).toBe("Pedanios 22/1");
    expect(productFamily("Cannabis Kaupastillen 10 Stk")).toBe("Cannabis Kaupastillen");
    expect(productFamily("CBD Öl 10ml")).toBe("CBD Öl");
    expect(productFamily("Vaporizer Zubehör")).toBe("Vaporizer Zubehör");
  });
});

describe("findClusters (REK-6)", () => {
  it("complaint + refunded order of the same family form a cluster", () => {
    const tickets = [
      withAffected("A", ["Tilray THC25 10g"]),
      withAffected("B", ["Tilray THC25 5g"], {
        orders: [
          order({ orderId: "SV-2", items: ["Tilray THC25 5g", "Vaporizer Zubehör"] }),
          order({ orderId: "SV-3", date: "2026-02-11", items: ["Tilray THC25 5g"], status: "erstattet" }),
        ],
      }),
    ];
    const clusters = findClusters(tickets, now);
    expect(clusters).toHaveLength(1);
    expect(clusters[0]).toMatchObject({ product: "Tilray THC25", ticketIds: ["A", "B"] });
    expect(clusters[0].incidents).toHaveLength(3);
  });

  it("other items of a multi-item order are not counted", () => {
    const tickets = [
      withAffected("A", ["Tilray THC25 5g"], { orders: [order({ items: ["Tilray THC25 5g", "Vaporizer Zubehör"] })] }),
      withAffected("B", ["Bedrocan 5g"], { orders: [order({ orderId: "SV-9", items: ["Bedrocan 5g", "Vaporizer Zubehör"] })] }),
    ];
    expect(findClusters(tickets, now)).toEqual([]);
  });

  it("tickets without a product defect (e.g. payment) are not incidents", () => {
    const payment = makeTicket({ id: "P", triage: { affectedProducts: ["Bedrocan 10g"] } as Triage });
    expect(findClusters([withAffected("A", ["Bedrocan 5g"]), payment], now)).toEqual([]);
  });

  it("a single incident or incidents older than 30 days are no cluster", () => {
    expect(findClusters([withAffected("A", ["Bedrocan 5g"])], now)).toEqual([]);
    const old = withAffected("B", ["Bedrocan 10g"], { receivedAt: "2026-01-20T10:00:00.000Z" });
    expect(findClusters([withAffected("A", ["Bedrocan 5g"]), old], now)).toEqual([]);
  });

  it("the same refunded order on two tickets counts once; tickets without triage are ignored", () => {
    const refunded = order({ orderId: "SV-7", items: ["Aurora 20/1 5g"], status: "erstattet" });
    const tickets = [makeTicket({ id: "A", orders: [refunded] }), makeTicket({ id: "B", orders: [refunded] })];
    expect(findClusters(tickets, now)).toEqual([]);
  });
});

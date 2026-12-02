import { describe, expect, it } from "vitest";
import { matchesQuery, searchTickets, transliterate } from "./search";
import { makeTicket } from "./testing";

const soellner = makeTicket({
  id: "TKT-1012",
  subject: "Doppelt abgebucht",
  customer: { name: "Renate Söllner", email: "r.soellner@web.de", customerSince: null },
  orders: [{ orderId: "SV-88377", date: "2026-03-07", items: ["Bedrocan 10g"], totalEur: 149, status: "in_bearbeitung" }],
});
const oezdemir = makeTicket({
  id: "TKT-1020",
  subject: "Danke!! 🌿",
  customer: { name: "Jasmin Özdemir-Bräutigam", email: "jasmin.oe@gmx.de", customerSince: null },
});
const anonymous = makeTicket({
  id: "TKT-1006",
  subject: "Chat abgebrochen",
  customer: { name: null, email: null, customerSince: null },
  messages: [],
});
const all = [soellner, oezdemir, anonymous];

describe("search", () => {
  it("transliterates umlauts and ß", () => {
    expect(transliterate("Söllner Straße Müller Bräutigam")).toBe("soellner strasse mueller braeutigam");
  });

  it('"soellner" finds Söllner', () => {
    expect(searchTickets(all, "soellner").map((t) => t.id)).toEqual(["TKT-1012"]);
  });

  it('"ozdemir" and "özdemir" find Özdemir', () => {
    expect(searchTickets(all, "ozdemir").map((t) => t.id)).toEqual(["TKT-1020"]);
    expect(searchTickets(all, "Özdemir").map((t) => t.id)).toEqual(["TKT-1020"]);
    expect(searchTickets(all, "braeutigam").map((t) => t.id)).toEqual(["TKT-1020"]);
  });

  it("finds by order id and item, case-insensitive", () => {
    expect(searchTickets(all, "sv-88377").map((t) => t.id)).toEqual(["TKT-1012"]);
    expect(searchTickets(all, "BEDROCAN").map((t) => t.id)).toEqual(["TKT-1012"]);
  });

  it("finds by ticket id fragment", () => {
    expect(searchTickets(all, "1006").map((t) => t.id)).toEqual(["TKT-1006"]);
  });

  it("multiple terms are AND-combined", () => {
    expect(searchTickets(all, "söllner bedrocan").map((t) => t.id)).toEqual(["TKT-1012"]);
    expect(searchTickets(all, "söllner danke")).toEqual([]);
  });

  it("empty query matches everything; null fields don't crash", () => {
    expect(searchTickets(all, "   ")).toHaveLength(3);
    expect(matchesQuery(anonymous, "abgebrochen")).toBe(true);
  });
});

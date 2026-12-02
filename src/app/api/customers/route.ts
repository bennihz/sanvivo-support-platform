import { db } from "@/store/db";

/** GET /api/customers — known customers (with email) for the simulator's picker. */
export async function GET() {
  const byEmail = new Map<string, { name: string | null; email: string; orders: number }>();
  for (const t of db.listTickets()) {
    const email = t.customer.email;
    if (!email || byEmail.has(email.toLowerCase())) continue;
    byEmail.set(email.toLowerCase(), { name: t.customer.name, email, orders: t.orders.length });
  }
  const customers = [...byEmail.values()].sort((a, b) => (a.name ?? a.email).localeCompare(b.name ?? b.email, "de"));
  return Response.json({ customers });
}

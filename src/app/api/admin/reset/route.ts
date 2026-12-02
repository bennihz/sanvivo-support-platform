import { db } from "@/store/db";

/** POST /api/admin/reset — restores the seed data and restarts the simulated clock. */
export async function POST() {
  db.resetDemo();
  return Response.json({ ok: true, now: db.now().toISOString() });
}

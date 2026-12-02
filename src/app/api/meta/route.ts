import { db } from "@/store/db";

/** GET /api/meta — simulated time for the header badge. */
export async function GET() {
  return Response.json({ now: db.now().toISOString() });
}

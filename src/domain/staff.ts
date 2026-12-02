import type { Staff } from "./types";

/** Demo staff. No auth: the UI header switcher sends the id as `x-staff-id`. */
export const STAFF: Staff[] = [
  { id: "lena", name: "Lena Hoffmann", role: "support" },
  { id: "jonas", name: "Jonas Weber", role: "support" },
  { id: "miriam", name: "Dr. Miriam Kaya", role: "pharmazie", title: "Apothekerin" },
  { id: "thomas", name: "Thomas Brandt", role: "apothekenleitung" },
  { id: "sabine", name: "Sabine Roth", role: "buchhaltung" },
];

export function findStaff(id: string | null | undefined): Staff | null {
  if (!id) return null;
  return STAFF.find((s) => s.id === id) ?? null;
}

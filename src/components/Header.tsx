"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { formatDateTime } from "@/domain/clock";
import { TEAM_LABELS } from "@/domain/labels";
import { STAFF } from "@/domain/staff";
import { api, notifyDataChanged, onDataChanged, setStaffId, useStaff } from "./client";
import { useToast } from "./Toasts";

export function Header() {
  const staff = useStaff();
  const pathname = usePathname();
  const toast = useToast();
  const [now, setNow] = useState<string | null>(null);

  // Simulated time: refresh every 30 s and after a demo reset.
  useEffect(() => {
    const load = () =>
      api<{ now: string }>("/api/meta", null)
        .then((d) => setNow(d.now))
        .catch(() => setNow(null));
    load();
    const timer = setInterval(load, 30_000);
    const unsubscribe = onDataChanged(load);
    return () => {
      clearInterval(timer);
      unsubscribe();
    };
  }, []);

  async function reset() {
    if (!confirm("Demo zurücksetzen? Alle Änderungen gehen verloren, die simulierte Zeit startet neu.")) return;
    try {
      await api("/api/admin/reset", staff, { method: "POST" });
      toast("Demo wurde zurückgesetzt.");
      notifyDataChanged();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  const navLink = (href: string, label: string) => {
    const active = href === "/" ? pathname === "/" || pathname.startsWith("/tickets") : pathname.startsWith(href);
    return (
      <Link
        href={href}
        className={`rounded px-2 py-1 ${active ? "bg-zinc-100 font-medium text-zinc-900" : "text-zinc-600 hover:text-zinc-900"}`}
      >
        {label}
      </Link>
    );
  };

  return (
    <header className="flex h-12 shrink-0 items-center gap-4 border-b border-zinc-200 bg-white px-4 text-sm">
      <Link href="/" className="font-semibold text-teal-800">
        Sanvivo Support
      </Link>
      <nav className="flex gap-1">
        {navLink("/", "Posteingang")}
        {navLink("/neu", "Neue Anfrage")}
      </nav>
      <div className="ml-auto flex items-center gap-3">
        <span
          title="Der Datensatz ist historisch. Die Uhr startet am 09.03.2026, 09:00 und läuft in Echtzeit weiter. Alle Alter und Fristen beziehen sich darauf."
          className="cursor-help rounded bg-amber-50 px-2 py-0.5 text-xs text-amber-800 ring-1 ring-amber-200"
        >
          Simulierte Zeit: {now ? formatDateTime(now) : "…"}
        </span>
        <label className="flex items-center gap-1 text-zinc-500">
          <span className="sr-only">Angemeldet als</span>
          <select
            value={staff?.id ?? ""}
            onChange={(e) => setStaffId(e.target.value)}
            className="rounded border border-zinc-300 bg-white px-2 py-1 text-sm text-zinc-900"
          >
            {STAFF.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({TEAM_LABELS[s.role]})
              </option>
            ))}
          </select>
        </label>
        <button onClick={reset} className="rounded px-2 py-1 text-xs text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800">
          Demo zurücksetzen
        </button>
      </div>
    </header>
  );
}

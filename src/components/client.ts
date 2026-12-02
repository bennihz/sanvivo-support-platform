"use client";
/**
 * Client-side plumbing: who is working (localStorage), API calls with the
 * x-staff-id header, and a "data changed" event so open views refetch.
 */
import { useSyncExternalStore } from "react";
import { findStaff, STAFF } from "@/domain/staff";
import type { Staff } from "@/domain/types";

const STAFF_KEY = "sanvivo.staffId";
const STAFF_EVENT = "sanvivo:staff";
const DATA_EVENT = "sanvivo:data-changed";
export const INBOX_URL_KEY = "sanvivo.inboxUrl";

function subscribeStaff(onChange: () => void) {
  window.addEventListener(STAFF_EVENT, onChange);
  window.addEventListener("storage", onChange); // other tabs
  return () => {
    window.removeEventListener(STAFF_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Current staff member; null during server render (localStorage is client-only). */
export function useStaff(): Staff | null {
  const id = useSyncExternalStore(
    subscribeStaff,
    () => localStorage.getItem(STAFF_KEY) ?? STAFF[0].id,
    () => null,
  );
  return findStaff(id) ?? (id === null ? null : STAFF[0]);
}

export function setStaffId(id: string) {
  localStorage.setItem(STAFF_KEY, id);
  window.dispatchEvent(new Event(STAFF_EVENT));
}

export function notifyDataChanged() {
  window.dispatchEvent(new Event(DATA_EVENT));
}

export function onDataChanged(callback: () => void): () => void {
  window.addEventListener(DATA_EVENT, callback);
  return () => window.removeEventListener(DATA_EVENT, callback);
}

/** fetch + JSON; throws an Error with the server's German message on failure. */
export async function api<T>(path: string, staff: Staff | null, init?: { method?: string; body?: unknown }): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: init?.method ?? "GET",
      headers: {
        ...(staff ? { "x-staff-id": staff.id } : {}),
        ...(init?.body !== undefined ? { "content-type": "application/json" } : {}),
      },
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new Error("Server nicht erreichbar. Bitte Verbindung prüfen.");
  }
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || data === null) {
    throw new Error(data?.error ?? `Unerwarteter Fehler (HTTP ${response.status}).`);
  }
  return data;
}

/** True when a keyboard shortcut should be ignored because the user is typing. */
export function isTyping(event: KeyboardEvent): boolean {
  const el = event.target as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
}

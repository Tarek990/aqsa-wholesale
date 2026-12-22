"use client";

// Tiny toast store: call toast.ok("...") or toast.error("...") from anywhere in the browser.
// <Toaster/> in the root layout draws them at the top of the screen.
export type Toast = { id: number; tone: "ok" | "bad"; text: string };

let list: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function dismissToast(id: number) {
  list = list.filter((t) => t.id !== id);
  emit();
}

function show(tone: Toast["tone"], text: string) {
  const id = nextId++;
  // The same message twice in a row replaces the old one; at most 3 on screen.
  list = [...list.filter((t) => t.text !== text), { id, tone, text }].slice(-3);
  emit();
  setTimeout(() => dismissToast(id), tone === "ok" ? 3000 : 6000);
}

export const toast = {
  ok: (text: string) => show("ok", text),
  error: (text: string) => show("bad", text),
};

export const toastStore = {
  subscribe(l: () => void) {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
  get: () => list,
};

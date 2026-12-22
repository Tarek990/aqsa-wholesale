"use client";

import { useSyncExternalStore } from "react";
import { dismissToast, toastStore, type Toast } from "@/lib/toast";

const NONE: Toast[] = [];

export function Toaster() {
  const list = useSyncExternalStore(toastStore.subscribe, toastStore.get, () => NONE);
  return (
    <div aria-live="polite" className="no-print pointer-events-none fixed inset-x-0 top-0 z-[70] mx-auto flex max-w-md flex-col gap-2 px-4 pt-[max(env(safe-area-inset-top),12px)]">
      {list.map((t) => (
        <button
          key={t.id}
          type="button"
          role={t.tone === "bad" ? "alert" : "status"}
          onClick={() => dismissToast(t.id)}
          className={`toast-in pointer-events-auto flex w-full items-center gap-2.5 rounded-2xl px-4 py-3 text-right text-sm leading-relaxed font-bold text-white shadow-lg ${t.tone === "ok" ? "bg-ok" : "bg-red-700"}`}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="shrink-0" aria-hidden="true">
            {t.tone === "ok" ? <path d="M5 13l4 4L19 7" /> : <path d="M12 8v5M12 16.5h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z" />}
          </svg>
          <span className="flex-1">{t.text}</span>
        </button>
      ))}
    </div>
  );
}

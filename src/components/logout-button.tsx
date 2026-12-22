"use client";

import { useState } from "react";
import { api } from "@/lib/api-client";
import { turnOffPush } from "@/lib/push-client";

// The same red button in the three apps, so it is always clear what it does.
export function LogoutButton({ className = "" }: { className?: string }) {
  const [busy, setBusy] = useState(false);
  async function logout() {
    setBusy(true);
    // The next person on this device must not get his notifications. Never blocks logging out.
    await Promise.race([turnOffPush(true).catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
    await api("POST", "/api/auth/logout").catch(() => {});
    window.location.href = "/login";
  }
  return (
    <button
      type="button"
      onClick={logout}
      disabled={busy}
      className={`flex w-full items-center justify-center gap-2 rounded-xl bg-[#c62828] font-bold text-white transition hover:bg-[#a91f1f] ${className}`}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 8l-4 4 4 4M6 12h9" />
      </svg>
      {busy ? "بنخرج…" : "تسجيل خروج"}
    </button>
  );
}

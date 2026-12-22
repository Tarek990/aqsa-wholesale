"use client";

import { Box, MobileHeader } from "@/components/mobile";
import { DetailSkeleton, LoadError } from "@/components/states";
import { api } from "@/lib/api-client";
import { useStore, useStoreSub } from "../shell";

// My profile for the storekeeper: name, phone and logout.
export default function StoreProfilePage() {
  const { me, meError, refresh } = useStore();
  const sub = useStoreSub();

  async function logout() {
    await api("POST", "/api/auth/logout").catch(() => {});
    window.location.href = "/login";
  }

  return (
    <>
      <MobileHeader title="حسابي" sub={sub} t="teal" />
      <div className="flex flex-col gap-3 p-4">
        {!me && (meError ? <LoadError message={meError} onRetry={refresh} /> : <DetailSkeleton />)}
        {me && (
          <>
            <div className="flex items-center gap-3 rounded-3xl bg-teal p-4.5 text-white">
              <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/15 text-2xl font-extrabold">{me.name.trim().charAt(0)}</div>
              <div className="flex flex-col">
                <strong className="text-lg">{me.name}</strong>
                <span className="text-sm opacity-85">أمين مخزن</span>
              </div>
            </div>
            <span className="mt-1 text-[13px] font-bold text-muted">بياناتي</span>
            <Box className="px-4">
              <div className="flex items-center justify-between py-3">
                <span className="text-sm text-muted">رقم الموبايل</span>
                <strong className="text-[15px]" dir="ltr">
                  {me.phone}
                </strong>
              </div>
            </Box>
            <p className="px-1 text-xs text-muted">لو عايز تغيّر بياناتك أو الباسورد، كلّم الإدارة.</p>
            <button onClick={logout} className="mt-3 h-[52px] rounded-2xl border border-[#d9b8b8] bg-white text-base font-bold text-bad">
              تسجيل خروج
            </button>
          </>
        )}
      </div>
    </>
  );
}

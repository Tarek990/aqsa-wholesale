"use client";

import { ArchCard } from "@/components/brand";
import { Box, MobileHeader } from "@/components/mobile";
import { LogoutButton } from "@/components/logout-button";
import { DetailSkeleton, LoadError } from "@/components/states";
import { useStore, useStoreSub } from "../shell";

// My profile for the storekeeper: name, phone and logout.
export default function StoreProfilePage() {
  const { me, meError, refresh } = useStore();
  const sub = useStoreSub();

  return (
    <>
      <MobileHeader title="حسابي" sub={sub} t="teal" />
      <div className="flex flex-col gap-3 p-4">
        {!me && (meError ? <LoadError message={meError} onRetry={refresh} /> : <DetailSkeleton />)}
        {me && (
          <>
            <ArchCard tone="teal" className="flex items-center gap-3.5">
              <div className="grid h-16 w-13 shrink-0 place-items-center rounded-t-full rounded-b-lg bg-stone pt-2 text-2xl font-extrabold text-night">{me.name.trim().charAt(0)}</div>
              <div className="flex flex-col">
                <strong className="text-lg">{me.name}</strong>
                <span className="text-sm opacity-85">أمين مخزن</span>
              </div>
            </ArchCard>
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
            <LogoutButton className="mt-3 h-[52px] text-base" />
          </>
        )}
      </div>
    </>
  );
}

"use client";

import Link from "next/link";
import { BellLink, Box, MobileHeader } from "@/components/mobile";
import { DetailSkeleton, LoadError } from "@/components/states";
import { api, egp } from "@/lib/api-client";
import { useMerchant, useSub } from "../shell";

function Row({ label, value, ltr }: { label: string; value: React.ReactNode; ltr?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-soft-2 py-3 last:border-0">
      <span className="text-sm text-muted">{label}</span>
      <strong className="text-[15px]" dir={ltr ? "ltr" : undefined}>
        {value}
      </strong>
    </div>
  );
}

// My profile: who I am, my terms with the company, help, and logout.
// Money (balance, payments, statement) lives in My wallet.
export default function ProfilePage() {
  const { home, homeError, reloadHome } = useMerchant();
  const sub = useSub();

  async function logout() {
    await api("POST", "/api/auth/logout").catch(() => {});
    window.location.href = "/login";
  }

  return (
    <>
      <MobileHeader title="حسابي" sub={sub} right={<BellLink href="/merchant/notifications" unread={home?.unread ?? 0} />} />
      <div className="flex flex-col gap-3 p-4">
        {!home && (homeError ? <LoadError message={homeError} onRetry={reloadHome} /> : <DetailSkeleton />)}
        {home && (
          <>
            <div className="flex items-center gap-3 rounded-3xl bg-brand p-4.5 text-white">
              <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/15 text-2xl font-extrabold">{home.name.trim().charAt(0)}</div>
              <div className="flex flex-col">
                <strong className="text-lg">{home.name}</strong>
                {home.shopName && <span className="text-sm opacity-85">{home.shopName}</span>}
              </div>
            </div>

            <span className="mt-1 text-[13px] font-bold text-muted">بياناتي</span>
            <Box className="px-4">
              <Row label="رقم الموبايل" value={home.phone} ltr />
              <Row label="اسم المحل" value={home.shopName ?? "—"} />
              <Row label="العنوان" value={home.address ?? "—"} />
            </Box>

            <span className="mt-1 text-[13px] font-bold text-muted">تعاملي مع الشركة</span>
            <Box className="px-4">
              <Row label="الخصم بتاعي" value={<span className={home.discountPct > 0 ? "text-red-600" : ""}>{home.discountPct}%</span>} />
              <Row label="أقصى مبلغ يبقى عليا" value={home.creditLimit == null ? "مفيش حد" : egp(home.creditLimit)} />
            </Box>
            <p className="px-1 text-xs text-muted">لو عايز تغيّر أي بيانات أو الباسورد، كلّم الشركة.</p>

            <span className="mt-1 text-[13px] font-bold text-muted">مساعدة</span>
            <Box className="flex flex-col px-4">
              {home.payTo.supportPhone && (
                <a href={`tel:${home.payTo.supportPhone}`} className="flex items-center justify-between border-b border-soft-2 py-3">
                  <span className="text-sm text-muted">كلّم الشركة</span>
                  <strong className="text-[15px] text-brand" dir="ltr">
                    {home.payTo.supportPhone}
                  </strong>
                </a>
              )}
              <Link href="/merchant/notifications" className="flex items-center justify-between py-3">
                <span className="text-sm text-muted">الإشعارات</span>
                <strong className="text-[15px] text-brand">{home.unread ? `${home.unread} جديدة` : "عرض"}</strong>
              </Link>
            </Box>

            <button onClick={logout} className="mt-3 h-[52px] rounded-2xl border border-[#d9b8b8] bg-white text-base font-bold text-bad">
              تسجيل خروج
            </button>
          </>
        )}
      </div>
    </>
  );
}

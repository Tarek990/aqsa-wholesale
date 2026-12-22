"use client";

import Link from "next/link";
import { BellLink, Center, MobileHeader } from "@/components/mobile";
import { ListSkeleton, LoadError } from "@/components/states";
import { dateAr, egp, lastActionAr, num } from "@/lib/api-client";
import { useData } from "@/lib/use-data";
import { ReorderButton } from "../reorder";
import { useMerchant, useSub } from "../shell";
import { StatusPill } from "../status";

type Row = { id: string; number: number; status: string; displayStatus: string; lineCount: number; amount: number; remaining: number | null; createdAt: string; updatedAt: string };

export default function OrdersPage() {
  const { home } = useMerchant();
  const sub = useSub();
  const { data, error, loading, reload } = useData<Row[]>("/api/merchant/orders");
  return (
    <>
      <MobileHeader title="أوردراتي" sub={sub} right={<BellLink href="/merchant/notifications" unread={home?.unread ?? 0} />} />
      <div className="flex flex-col gap-3 p-4">
        {error && <LoadError message={error} onRetry={reload} busy={loading} />}
        {!data && !error && <ListSkeleton />}
        {data && !data.length && (
          <Center>
            لسه ما عملتش أوردرات.{" "}
            <Link href="/merchant" className="font-bold text-brand underline">
              ابدأ من المنتجات
            </Link>
          </Center>
        )}
        {data?.map((o) => (
          <div key={o.id} className="overflow-hidden rounded-2xl border border-soft-2 bg-white">
          <Link href={`/merchant/orders/${o.id}`} className="flex items-center gap-3 px-3.5 py-3 active:bg-[#f6f2fa]">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex items-center gap-2">
                <strong className="text-base">أوردر #{num(o.number)}</strong>
                <StatusPill s={o.displayStatus} />
              </div>
              <span className="text-[13px] text-muted">
                {dateAr(o.createdAt)} · <span className="font-bold text-ink">{egp(o.amount)}</span>
              </span>
              {lastActionAr(o) && <span className="text-xs text-muted">{lastActionAr(o)}</span>}
            </div>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-muted" aria-hidden="true">
              <path d="M15 6l-6 6 6 6" />
            </svg>
          </Link>
          {(o.status === "prepared" || o.status === "cancelled") && <ReorderButton id={o.id} number={o.number} className="h-11 w-full border-t border-soft-2 text-sm text-brand active:bg-soft" />}
          </div>
        ))}
      </div>
    </>
  );
}

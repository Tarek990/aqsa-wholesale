"use client";

import Link from "next/link";
import { BellLink, Center, MobileHeader } from "@/components/mobile";
import { dateAr, egp, num } from "@/lib/api-client";
import { useData } from "@/lib/use-data";
import { useMerchant, useSub } from "../shell";
import { StatusPill } from "../status";

type Row = { id: string; number: number; status: string; displayStatus: string; lineCount: number; amount: number; remaining: number | null; createdAt: string };

function hint(o: Row) {
  if (o.status === "new") return "مستني المخزن يبدأ التجهيز · تقدر تعدّله";
  if (o.status === "preparing") return "المخزن بيجهزه دلوقتي";
  if (o.status === "cancelled") return "الأوردر اتلغى";
  return o.remaining && o.remaining > 0 ? `الباقي عليك ${egp(o.remaining)}` : "خالص";
}

export default function OrdersPage() {
  const { home } = useMerchant();
  const sub = useSub();
  const { data, error } = useData<Row[]>("/api/merchant/orders");
  return (
    <>
      <MobileHeader title="أوردراتي" sub={sub} right={<BellLink href="/merchant/notifications" unread={home?.unread ?? 0} />} />
      <div className="flex flex-col gap-3 p-4">
        {error && <Center>{error}</Center>}
        {!data && !error && <Center>جاري التحميل…</Center>}
        {data && !data.length && (
          <Center>
            لسه ما عملتش أوردرات.{" "}
            <Link href="/merchant" className="font-bold text-brand underline">
              ابدأ من المنتجات
            </Link>
          </Center>
        )}
        {data?.map((o) => (
          <Link key={o.id} href={`/merchant/orders/${o.id}`} className="flex flex-col gap-2 rounded-2xl border border-soft-2 bg-white p-3.5">
            <div className="flex items-center justify-between">
              <strong className="text-base">أوردر #{num(o.number)}</strong>
              <StatusPill s={o.displayStatus} />
            </div>
            <div className="flex justify-between text-sm text-muted">
              <span>
                {dateAr(o.createdAt)} · {o.lineCount.toLocaleString("ar-EG-u-nu-latn")} أصناف
              </span>
              <span className="font-bold text-ink">{egp(o.amount)}</span>
            </div>
            <span className="text-[13px] text-muted">{hint(o)}</span>
          </Link>
        ))}
      </div>
    </>
  );
}

"use client";

import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { Icon } from "@/components/icons";
import { ListSkeleton, LoadError } from "@/components/states";
import { dateAr, egp, lastActionAr, num } from "@/lib/api-client";
import { useData } from "@/lib/use-data";
import { StatusPill } from "../status";
import { PageHead } from "../top-bar";

type Row = { id: string; number: number; status: string; displayStatus: string; lineCount: number; amount: number; remaining: number | null; createdAt: string; updatedAt: string };

export default function OrdersPage() {
  const { data, error, loading, reload } = useData<Row[]>("/api/merchant/orders");
  return (
    <>
      <PageHead title="الطلبات" />
      <div className="flex flex-col gap-3">
        {error && <LoadError message={error} onRetry={reload} busy={loading} />}
        {!data && !error && <ListSkeleton />}
        {data && !data.length && (
          <EmptyState art="orders" title="لسه ما عملتش أي طلب" action={{ href: "/merchant/products", label: "ابدأ التسوّق" }}>
            اختار المنتجات اللي محتاجها، وتابع طلبك من هنا أول بأول.
          </EmptyState>
        )}
        {!!data?.length && (
          <div className="grid gap-3 lg:grid-cols-2 lg:gap-4">
            {data.map((o) => (
              <Link key={o.id} href={`/merchant/orders/${o.id}`} className="flex items-center gap-3 rounded-2xl border border-soft-2 bg-white p-4 transition-shadow hover:shadow-[0_6px_20px_rgb(42_18_64/0.1)] active:bg-soft">
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-[17px]">أوردر #{num(o.number)}</strong>
                    <StatusPill s={o.displayStatus} />
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm text-muted">{dateAr(o.createdAt)}</span>
                    <strong className="text-[17px] text-brand-2">{egp(o.amount)}</strong>
                  </div>
                  {!!o.remaining && <span className="text-sm font-bold text-warn">الباقي عليك منه {egp(o.remaining)}</span>}
                  {lastActionAr(o) && <span className="text-[13px] text-muted">{lastActionAr(o)}</span>}
                </div>
                <Icon name="chevron" className="text-muted" />
              </Link>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

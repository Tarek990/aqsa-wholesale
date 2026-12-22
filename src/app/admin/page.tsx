"use client";

import Link from "next/link";
import { LoadError, TilesSkeleton } from "@/components/states";
import { Card, PageHead } from "@/components/ui";
import { egp } from "@/lib/api-client";
import { useData } from "@/lib/use-data";

type Overview = {
  merchants: number;
  activeMerchants: number;
  storekeepers: number;
  products: number;
  newOrders: number;
  preparingOrders: number;
  pendingPayments: number;
  totalOwed: number;
};

export default function AdminHome() {
  const { data, error, loading, reload } = useData<Overview>("/api/admin/overview");
  const tiles = data
    ? [
        { label: "تجار مفعّلين", value: `${data.activeMerchants} من ${data.merchants}`, href: "/admin/merchants" },
        { label: "منتجات", value: String(data.products), href: "/admin/products" },
        { label: "أمناء مخزن مفعّلين", value: String(data.storekeepers), href: "/admin/staff" },
        { label: "أوردرات جديدة", value: String(data.newOrders), href: "/admin/orders" },
        { label: "بيتجهز دلوقتي", value: String(data.preparingOrders), href: "/admin/orders" },
        { label: "دفعات مستنية موافقة", value: String(data.pendingPayments), href: "/admin/payments" },
        { label: "إجمالي اللي على التجار", value: egp(data.totalOwed), href: "/admin/merchants" },
      ]
    : [];

  return (
    <>
      <PageHead title="أهلًا بيك" sub="ملخص سريع للسيستم" />
      {error && <LoadError message={error} onRetry={reload} busy={loading} />}
      {!data && !error && <TilesSkeleton />}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((t) => (
          <Link key={t.label} href={t.href}>
            <Card className="p-5 transition hover:border-brand-2">
              <div className="text-sm text-muted">{t.label}</div>
              <div className="num mt-2 text-2xl font-extrabold text-ink">{t.value}</div>
            </Card>
          </Link>
        ))}
      </div>
      <Card className="mt-6 p-5 text-sm leading-7 text-muted">
        ابدأ بإضافة <Link href="/admin/products" className="font-bold text-brand underline">الأقسام والمنتجات</Link>، وبعدها{" "}
        <Link href="/admin/merchants" className="font-bold text-brand underline">التجار</Link> و
        <Link href="/admin/staff" className="font-bold text-brand underline">أمناء المخزن</Link>.
      </Card>
    </>
  );
}

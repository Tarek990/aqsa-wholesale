"use client";

import { useState, type ReactNode } from "react";
import { ArchAvatar } from "@/components/brand";
import { LoadError } from "@/components/states";
import { Card, Loading, PageHead, Tabs } from "@/components/ui";
import { dateAr, egp, num } from "@/lib/api-client";
import { useData } from "@/lib/use-data";

type Person = { id: string; name: string; shopName: string | null };
type Report = {
  totals: { sales: number; orders: number; collected: number; average: number };
  products: { id: string; name: string; categoryName: string | null; packs: number; orders: number; total: number }[];
  merchants: (Person & { orders: number; total: number; paid: number })[];
  notOrdering: (Person & { phone: string; lastOrderAt: string | null; days: number })[];
  notPaying: (Person & { phone: string; balance: number; lastPaymentAt: string | null; days: number })[];
};
type Days = "7" | "30" | "90" | "365" | "0";
type Quiet = "7" | "14" | "30" | "60";

export default function ReportsPage() {
  const [days, setDays] = useState<Days>("30");
  const [quiet, setQuiet] = useState<Quiet>("14");
  const { data, error, loading, reload } = useData<Report>(`/api/admin/reports?days=${days}&quiet=${quiet}`);
  return (
    <>
      <PageHead title="التقارير" sub="المبيعات محسوبة من الأوردرات اللي اتجهزت، بالكميات اللي اتجهزت فعلًا." />
      <Tabs
        label="الفترة"
        value={days}
        onChange={setDays}
        options={[
          ["7", "آخر 7 أيام"],
          ["30", "آخر 30 يوم"],
          ["90", "آخر 3 شهور"],
          ["365", "آخر سنة"],
          ["0", "من الأول"],
        ]}
      />
      {error && (
        <div className="mt-4">
          <LoadError message={error} onRetry={reload} busy={loading} />
        </div>
      )}
      {!data && !error && <Loading />}
      {data && (
        <div className={`mt-6 flex flex-col gap-6 transition-opacity ${loading ? "opacity-50" : ""}`}>
          <Card className="grid grid-cols-2 gap-x-6 gap-y-5 p-5 lg:grid-cols-4">
            <Figure label="مبيعات اتجهزت" value={egp(data.totals.sales)} strong />
            <Figure label="فلوس اتحصّلت" value={egp(data.totals.collected)} />
            <Figure label="عدد الأوردرات" value={num(data.totals.orders)} />
            <Figure label="متوسط الأوردر" value={egp(data.totals.average)} />
          </Card>
          <div className="grid items-start gap-6 xl:grid-cols-2">
            <Section title="المنتجات الأكتر مبيعًا" hint="الترتيب بقيمة المبيعات بعد خصم التاجر." empty="مفيش مبيعات في الفترة دي." rows={data.products.length}>
              {data.products.map((p, i) => (
                <Bar key={p.id} rank={i + 1} name={p.name} sub={`${p.packs.toLocaleString("en-US")} باكو في ${num(p.orders)} أوردر`} value={p.total} max={data.products[0].total} />
              ))}
            </Section>
            <Section title="أكبر التجار" hint="الترتيب بقيمة اللي اتجهز لهم." empty="مفيش أوردرات اتجهزت في الفترة دي." rows={data.merchants.length}>
              {data.merchants.map((m, i) => (
                <Bar key={m.id} rank={i + 1} name={m.shopName ? `${m.name}، ${m.shopName}` : m.name} sub={`${num(m.orders)} أوردر، ودفع ${egp(m.paid)}`} value={m.total} max={data.merchants[0].total} />
              ))}
            </Section>
          </div>
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-extrabold">تجار محتاجين متابعة</h2>
              <Tabs
                label="المدة"
                value={quiet}
                onChange={setQuiet}
                options={[
                  ["7", "أكتر من أسبوع"],
                  ["14", "أسبوعين"],
                  ["30", "شهر"],
                  ["60", "شهرين"],
                ]}
              />
            </div>
            <div className="grid items-start gap-6 xl:grid-cols-2">
              <Section title="ما طلبوش من فترة" empty="كل التجار طلبوا قريب." rows={data.notOrdering.length}>
                {data.notOrdering.map((m) => (
                  <Quiet key={m.id} m={m} text={m.lastOrderAt ? `آخر أوردر ${dateAr(m.lastOrderAt)}` : "ما طلبش ولا مرة"} side={`${num(m.days)} يوم`} />
                ))}
              </Section>
              <Section title="عليهم فلوس وما دفعوش من فترة" empty="مفيش حد متأخر في الدفع." rows={data.notPaying.length}>
                {data.notPaying.map((m) => (
                  <Quiet key={m.id} m={m} text={`${m.lastPaymentAt ? `آخر دفعة ${dateAr(m.lastPaymentAt)}` : "ما دفعش ولا مرة"}، متأخر ${num(m.days)} يوم`} side={egp(m.balance)} bad />
                ))}
              </Section>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Figure({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="text-sm text-muted">{label}</div>
      <div className={`num mt-0.5 text-xl font-extrabold sm:text-2xl ${strong ? "text-brand" : ""}`}>{value}</div>
    </div>
  );
}

function Section({ title, hint, empty, rows, children }: { title: string; hint?: string; empty: string; rows: number; children: ReactNode }) {
  return (
    <Card className="p-5">
      <h3 className="text-lg font-extrabold">{title}</h3>
      {hint && <p className="text-[13px] text-muted">{hint}</p>}
      {rows ? <ol className="mt-4 flex flex-col gap-4">{children}</ol> : <p className="py-8 text-center text-sm text-muted">{empty}</p>}
    </Card>
  );
}

function Bar({ rank, name, sub, value, max }: { rank: number; name: string; sub: string; value: number; max: number }) {
  return (
    <li className="flex gap-3">
      <span className={`grid size-8 shrink-0 place-items-center rounded-full text-sm font-extrabold ${rank === 1 ? "bg-stone text-[#2b1e00]" : "bg-soft-2 text-brand"}`}>{num(rank)}</span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3 text-[15px]">
          <span className="truncate font-bold">{name}</span>
          <span className="num font-extrabold">{egp(value)}</span>
        </div>
        <div className="my-1 h-2 overflow-hidden rounded-full bg-soft-2">
          <div className="h-full rounded-full bg-brand-2" style={{ width: `${max > 0 ? Math.max((value / max) * 100, 2) : 0}%` }} />
        </div>
        <div className="text-[13px] text-muted">{sub}</div>
      </div>
    </li>
  );
}

function Quiet({ m, text, side, bad }: { m: Person & { phone: string }; text: string; side: string; bad?: boolean }) {
  return (
    <li className="flex items-center gap-3">
      <ArchAvatar name={m.name} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-bold">{m.shopName ? `${m.name}، ${m.shopName}` : m.name}</div>
        <div className="text-[13px] text-muted">{text}</div>
        <a href={`tel:${m.phone}`} className="text-[13px] font-bold text-brand-2 underline">
          <bdi>{m.phone}</bdi>
        </a>
      </div>
      <span className={`num text-[15px] font-extrabold ${bad ? "text-bad" : ""}`}>{side}</span>
    </li>
  );
}

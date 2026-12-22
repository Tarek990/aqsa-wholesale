"use client";

import Link from "next/link";
import { useState } from "react";
import { ArchAvatar } from "@/components/brand";
import { Icon, type IconName } from "@/components/icons";
import { HomeSkeleton, LoadError } from "@/components/states";
import { Card, Chip, PageHead } from "@/components/ui";
import { egp, num, timeAgoAr } from "@/lib/api-client";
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
type Day = { day: string; prepared: number; collected: number };
type Dashboard = {
  week: { days: Day[]; prepared: number; collected: number };
  debtors: { id: string; name: string; shopName: string | null; balance: number; creditLimit: number | null }[];
  latest: { id: string; number: number; status: "new" | "preparing" | "prepared" | "cancelled"; merchantName: string; updatedAt: string; total: number; lineCount: number }[];
};

const ST = { new: ["جديد", "brand"], preparing: ["بيتجهز", "warn"], prepared: ["اتجهز", "ok"], cancelled: ["ملغي", "muted"] } as const;

export default function AdminHome() {
  const o = useData<Overview>("/api/admin/overview");
  const d = useData<Dashboard>("/api/admin/dashboard");
  const error = o.error ?? d.error;
  // Today according to the server (Cairo time).
  const day = d.data?.week.days.at(-1)?.day;
  const today = day && new Date(`${day}T12:00:00`).toLocaleDateString("ar-EG-u-nu-latn", { weekday: "long", day: "numeric", month: "long" });

  return (
    <>
      <PageHead title="أهلًا بيك" sub={today ? `النهارده ${today}` : "…"} />
      {error && (!o.data || !d.data) && <LoadError message={error} onRetry={() => (o.reload(), d.reload())} busy={o.loading || d.loading} />}
      {!error && (!o.data || !d.data) && <HomeSkeleton />}
      {o.data && d.data && (
        <div className="flex flex-col gap-6">
          {(!o.data.products || !o.data.merchants) && <FirstSteps o={o.data} />}
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
            <WeekArcade week={d.data.week} />
            <Waiting o={o.data} />
          </div>
          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
            <Latest list={d.data.latest} />
            <Debtors total={o.data.totalOwed} list={d.data.debtors} />
          </div>
          <p className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
            <Link href="/admin/merchants" className="hover:text-brand hover:underline">
              <b className="text-ink">{o.data.activeMerchants}</b> تاجر مفعّل من {o.data.merchants}
            </Link>
            <Link href="/admin/products" className="hover:text-brand hover:underline">
              <b className="text-ink">{o.data.products}</b> منتج
            </Link>
            <Link href="/admin/staff" className="hover:text-brand hover:underline">
              <b className="text-ink">{o.data.storekeepers}</b> أمين مخزن مفعّل
            </Link>
          </p>
        </div>
      )}
    </>
  );
}

/* The week as the arcade from the logo: one arch per day, filled by that day's amount. */
function WeekArcade({ week }: { week: Dashboard["week"] }) {
  const [kind, setKind] = useState<"prepared" | "collected">("prepared");
  const [picked, setPicked] = useState<string | null>(null);
  const max = Math.max(...week.days.map((x) => x[kind]), 0);
  const day = week.days.find((x) => x.day === picked);
  const dayName = (s: string, style: "long" | "short") => new Date(`${s}T12:00:00`).toLocaleDateString("ar-EG", { weekday: style });
  const last = week.days[week.days.length - 1]?.day;
  const fill = kind === "prepared" ? "bg-stone" : "bg-[#23a596]";

  return (
    <section className="flex flex-col overflow-hidden rounded-3xl bg-night px-5 pt-5 text-white sm:px-7 sm:pt-6" aria-label="حركة الأسبوع">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div aria-live="polite">
          <div className="text-sm text-white/75">
            {kind === "prepared" ? "قيمة اللي اتجهز" : "الفلوس اللي اتحصّلت"} {day ? `يوم ${dayName(day.day, "long")}` : "في آخر 7 أيام"}
          </div>
          <div className="num mt-1 text-4xl leading-tight font-extrabold sm:text-5xl">{egp(day ? day[kind] : week[kind])}</div>
        </div>
        <div className="flex rounded-xl bg-white/10 p-1" role="group" aria-label="اختار الرقم">
          {(
            [
              ["prepared", "اللي اتجهز"],
              ["collected", "اللي اتحصّل"],
            ] as const
          ).map(([k, label]) => (
            <button key={k} onClick={() => setKind(k)} aria-pressed={kind === k} className={`h-10 rounded-lg px-3.5 text-sm font-bold transition-colors ${kind === k ? "bg-white text-brand" : "text-white/85 hover:text-white"}`}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-6 grid flex-1 grid-cols-7 items-end gap-1.5 sm:gap-4">
        {week.days.map((x) => {
          const v = x[kind];
          const on = picked === x.day;
          return (
            <button
              key={x.day}
              onClick={() => setPicked(on ? null : x.day)}
              aria-pressed={on}
              aria-label={`${dayName(x.day, "long")}: ${egp(v)}`}
              title={egp(v)}
              className="group flex flex-col items-center gap-2 pb-4"
            >
              <span className={`relative block h-36 w-full max-w-24 overflow-hidden rounded-t-full bg-white/10 transition-shadow sm:h-44 ${on ? "ring-3 ring-white" : "group-hover:ring-2 group-hover:ring-white/40"}`}>
                <span className={`arch-fill absolute inset-x-0 bottom-0 ${fill}`} style={{ height: max ? `${v ? Math.max((v / max) * 100, 4) : 0}%` : 0 }} />
              </span>
              <span className={`text-xs sm:text-sm ${x.day === last || on ? "font-extrabold text-white" : "text-white/75"}`}>{x.day === last ? "النهارده" : dayName(x.day, "long")}</span>
            </button>
          );
        })}
      </div>
      <div className="-mx-5 h-2 bg-teal sm:-mx-7" />
    </section>
  );
}

function Waiting({ o }: { o: Overview }) {
  const items: { n: number; label: string; hint: string; href: string; icon: IconName }[] = [
    { n: o.pendingPayments, label: "دفعات مستنية موافقتك", hint: "راجع الوصولات", href: "/admin/payments", icon: "payments" },
    { n: o.newOrders, label: "أوردرات جديدة", hint: "لسه المخزن ما بدأش فيها", href: "/admin/orders?status=new", icon: "orders" },
    { n: o.preparingOrders, label: "بتتجهز دلوقتي", hint: "في المخزن", href: "/admin/orders?status=preparing", icon: "staff" },
  ];
  return (
    <Card className="flex flex-col p-5">
      <h2 className="text-lg font-extrabold">اللي شغال دلوقتي</h2>
      <div className="mt-2 flex flex-1 flex-col divide-y divide-soft-2">
        {items.map((i) => (
          <Link key={i.href} href={i.href} className="group flex flex-1 items-center gap-3 py-4">
            <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${i.n ? "bg-[#ffedb8] text-[#5c4300]" : "bg-soft text-muted"}`}>
              <Icon name={i.icon} size={22} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-bold group-hover:text-brand">{i.label}</span>
              <span className="block text-[13px] text-muted">{i.n ? i.hint : "مفيش حاجة"}</span>
            </span>
            <span className={`num text-3xl font-extrabold ${i.n ? "text-ink" : "text-[#8a8396]"}`}>{num(i.n)}</span>
          </Link>
        ))}
      </div>
    </Card>
  );
}

function Latest({ list }: { list: Dashboard["latest"] }) {
  return (
    <Card>
      <div className="flex items-center justify-between px-5 pt-5 pb-2">
        <h2 className="text-lg font-extrabold">آخر الأوردرات</h2>
        <Link href="/admin/orders" className="text-sm font-bold text-brand-2 hover:underline">
          كل الأوردرات
        </Link>
      </div>
      {!list.length && <p className="px-5 py-10 text-center text-sm text-muted">لسه مفيش أوردرات. أول أوردر هيظهر هنا.</p>}
      <div className="flex flex-col pb-2">
        {list.map((o) => (
          <Link key={o.id} href={`/admin/orders?open=${o.id}`} className="flex items-center gap-3 px-5 py-2.5 transition-colors hover:bg-soft">
            <ArchAvatar name={o.merchantName} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-bold">{o.merchantName}</span>
              <span className="block text-[13px] text-muted">
                أوردر #{num(o.number)}، {timeAgoAr(o.updatedAt)}
              </span>
            </span>
            <Chip tone={ST[o.status][1]}>{ST[o.status][0]}</Chip>
            <span className="num w-24 text-left font-extrabold sm:w-28">{egp(o.total)}</span>
          </Link>
        ))}
      </div>
    </Card>
  );
}

function Debtors({ total, list }: { total: number; list: Dashboard["debtors"] }) {
  const top = list[0]?.balance ?? 0;
  return (
    <Card className="p-5">
      <h2 className="text-lg font-extrabold">{total < 0 ? "ليهم عندك" : "ليك عند التجار"}</h2>
      <div className="num mt-1 text-3xl font-extrabold text-brand">{egp(Math.abs(total))}</div>
      {!list.length && <p className="mt-4 text-sm text-muted">مفيش تاجر عليه فلوس دلوقتي.</p>}
      <div className="mt-4 flex flex-col gap-4">
        {list.map((m) => (
          <Link key={m.id} href="/admin/merchants" className="group flex flex-col gap-1.5">
            <span className="flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate font-bold group-hover:text-brand">{m.name}</span>
              <span className="num font-extrabold">{egp(m.balance)}</span>
            </span>
            <span className="block h-2 overflow-hidden rounded-full bg-soft-2">
              <span className="block h-full rounded-full bg-brand-2" style={{ width: `${Math.max((m.balance / top) * 100, 3)}%` }} />
            </span>
            {m.creditLimit != null && <span className={`text-xs ${m.balance >= m.creditLimit ? "font-bold text-red-700" : "text-muted"}`}>{m.balance >= m.creditLimit ? "وصل لحده الأقصى" : "حده الأقصى"} {egp(m.creditLimit)}</span>}
          </Link>
        ))}
      </div>
    </Card>
  );
}

function FirstSteps({ o }: { o: Overview }) {
  return (
    <Card className="p-5 text-[15px] leading-8">
      عشان التجار يقدروا يطلبوا: {!o.products && <Link href="/admin/products" className="font-bold text-brand-2 underline">ضيف الأقسام والمنتجات</Link>}
      {!o.products && !o.merchants && "، وبعدها "}
      {!o.merchants && <Link href="/admin/merchants" className="font-bold text-brand-2 underline">ضيف التجار</Link>}.
    </Card>
  );
}

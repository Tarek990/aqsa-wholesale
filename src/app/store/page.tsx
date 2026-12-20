"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BellLink, Center, MobileHeader } from "@/components/mobile";
import { api, num, timeAgoAr } from "@/lib/api-client";
import { useData } from "@/lib/use-data";
import { useStore, useStoreSub } from "./shell";

type Row = {
  id: string;
  number: number;
  status: string;
  createdAt: string;
  preparingStartedAt: string | null;
  preparedAt: string | null;
  merchantName: string;
  shopName: string | null;
  preparedByName: string | null;
  lineCount: number;
};
type List = { counts: { new: number; preparing: number }; orders: Row[] };
type F = "new" | "preparing" | "prepared";

const FILTERS: [F, string][] = [
  ["new", "جديدة"],
  ["preparing", "بتتجهز"],
  ["prepared", "اتجهزت"],
];
const STORE_STATUS: Record<string, [string, string]> = {
  new: ["محتاج يتجهز", "bg-warn-bg text-warn"],
  preparing: ["بيتجهز", "bg-teal-bg text-teal-2"],
  prepared: ["اتجهز", "bg-ok-bg text-ok"],
  cancelled: ["اتلغى", "bg-soft text-muted"],
};

export default function StoreHome() {
  const { unread, me } = useStore();
  const sub = useStoreSub();
  const [f, setF] = useState<F>("new");
  const { data, error, reload } = useData<List>(`/api/store/orders?status=${f}`);

  // New orders show up without refreshing the page.
  useEffect(() => {
    const t = setInterval(reload, 30000);
    return () => clearInterval(t);
  }, [reload]);

  async function logout() {
    await api("POST", "/api/auth/logout").catch(() => {});
    window.location.href = "/login";
  }

  return (
    <>
      <MobileHeader title="الأوردرات" sub={sub} t="teal" right={<BellLink href="/store/notifications" unread={unread} t="teal" />} />
      <div className="flex flex-col gap-3 p-4">
        <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-[#e5ebea] p-1">
          {FILTERS.map(([k, label]) => {
            const c = k === "new" ? data?.counts.new : k === "preparing" ? data?.counts.preparing : undefined;
            return (
              <button
                key={k}
                onClick={() => setF(k)}
                aria-pressed={f === k}
                className={`h-10 rounded-xl text-[13px] font-bold ${f === k ? "bg-white text-teal-2" : "text-muted"}`}
              >
                {label}
                {c != null ? ` (${num(c)})` : ""}
              </button>
            );
          })}
        </div>
        {error && <Center>{error}</Center>}
        {!data && !error && <Center>جاري التحميل…</Center>}
        {data && !data.orders.length && <Center>مفيش أوردرات هنا دلوقتي.</Center>}
        {data?.orders.map((o) => {
          const [label, cls] = STORE_STATUS[o.status] ?? STORE_STATUS.new;
          const when = o.status === "prepared" ? `اتجهز ${timeAgoAr(o.preparedAt!)}` : `وصل ${timeAgoAr(o.createdAt)}`;
          return (
            <Link key={o.id} href={`/store/orders/${o.id}`} className="flex flex-col gap-1.5 rounded-2xl border border-[#e5ebea] bg-white p-3.5">
              <div className="flex items-center justify-between">
                <strong className="text-base">أوردر #{num(o.number)}</strong>
                <span className={`rounded-xl px-3 py-1 text-[13px] font-bold ${cls}`}>{label}</span>
              </div>
              <span className="text-[15px] font-semibold">
                {o.merchantName}
                {o.shopName ? ` · ${o.shopName}` : ""}
              </span>
              <span className="text-[13px] text-muted">
                {num(o.lineCount)} أصناف · {when}
                {o.status !== "new" && o.preparedByName ? ` · ${o.preparedByName === me?.name ? "انت" : o.preparedByName}` : ""}
              </span>
            </Link>
          );
        })}
        <button onClick={logout} className="mt-6 self-center text-[13px] font-bold text-bad underline">
          تسجيل خروج
        </button>
      </div>
    </>
  );
}

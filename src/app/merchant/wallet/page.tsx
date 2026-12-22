"use client";

import Link from "next/link";
import { BellLink, Box, Center, MobileHeader, Note } from "@/components/mobile";
import { DetailSkeleton, LoadError } from "@/components/states";
import { dateAr, egp } from "@/lib/api-client";
import { useData } from "@/lib/use-data";
import { useMerchant, useSub } from "../shell";

type Move = { type: "order" | "payment"; id: string; label: string; at: string | null; amount: number; status: string; rejectReason?: string | null };
type Statement = { due: number; paid: number; pending: number; balance: number; moves: Move[] };

const PAY_NOTE: Record<string, [string, string]> = {
  approved: ["اتأكدت", "text-ok"],
  pending: ["مستنية موافقة الأدمن", "text-warn"],
  rejected: ["اترفضت", "text-muted line-through"],
};

export default function WalletPage() {
  const { home } = useMerchant();
  const sub = useSub();
  const { data, error, loading, reload } = useData<Statement>("/api/merchant/statement");

  return (
    <>
      <MobileHeader title="محفظتي" sub={sub} right={<BellLink href="/merchant/notifications" unread={home?.unread ?? 0} />} />
      <div className="flex flex-col gap-3 p-4">
        {error && <LoadError message={error} onRetry={reload} busy={loading} />}
        {!data && !error && <DetailSkeleton />}
        {data && (
          <>
            <div className="flex flex-col gap-1 rounded-3xl bg-brand p-4.5 text-white">
              <span className="text-sm opacity-85">{data.balance < 0 ? "ليك عند الشركة" : "الباقي عليك"}</span>
              <strong className="text-3xl font-extrabold">{egp(Math.abs(data.balance))}</strong>
              {home?.creditLimit != null && (
                <span className="text-xs opacity-80">
                  أقصى مبلغ مسموح: {egp(home.creditLimit)}
                  {home.openOrders > 0 ? ` · أوردرات لسه ما اتجهزتش: ${egp(home.openOrders)}` : ""} · المتاح ليك: {egp(home.available)}
                </span>
              )}
            </div>
            {data.balance > 0 && (
              <Link href="/merchant/pay" className="grid h-[52px] place-items-center rounded-2xl bg-brand-2 text-base font-bold text-white">
                ادفع وارفع الوصل
              </Link>
            )}
            <div className="grid grid-cols-2 gap-2.5">
              <Box className="flex flex-col gap-0.5 p-3.5">
                <span className="text-[13px] text-muted">إجمالي المطلوب</span>
                <strong className="text-[17px]">{egp(data.due)}</strong>
              </Box>
              <Box className="flex flex-col gap-0.5 p-3.5">
                <span className="text-[13px] text-muted">إجمالي المدفوع</span>
                <strong className="text-[17px] text-ok">{egp(data.paid)}</strong>
              </Box>
            </div>
            {data.pending > 0 && <Note>فيه دفعات بـ {egp(data.pending)} مستنية موافقة الأدمن.</Note>}
            <strong className="mt-1 text-[15px]">التحويلات</strong>
            {!data.moves.length && <Center>لسه مفيش حركات. أول ما أوردر يتجهز هيظهر هنا.</Center>}
            {data.moves.map((m) => {
              const isPay = m.type === "payment";
              const [note, color] = isPay ? (PAY_NOTE[m.status] ?? PAY_NOTE.pending) : ["قيمة اللي اتجهز", "text-ink"];
              const row = (
                <>
                  <div className="flex flex-col">
                    <strong className="text-sm">{m.label}</strong>
                    <span className="text-xs text-muted">
                      {dateAr(m.at)} · {note}
                      {m.rejectReason ? ` (${m.rejectReason})` : ""}
                    </span>
                  </div>
                  <strong className={`text-[15px] whitespace-nowrap ${color}`}>
                    {isPay ? "+ " : "− "}
                    {egp(m.amount)}
                  </strong>
                </>
              );
              return isPay ? (
                <Box key={m.id} className="flex items-center justify-between px-3.5 py-3">
                  {row}
                </Box>
              ) : (
                <Link key={m.id} href={`/merchant/orders/${m.id}`} className="flex items-center justify-between rounded-2xl border border-soft-2 bg-white px-3.5 py-3">
                  {row}
                </Link>
              );
            })}
          </>
        )}
      </div>
    </>
  );
}

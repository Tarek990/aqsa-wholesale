"use client";

import Link from "next/link";
import { ArchCard } from "@/components/brand";
import { EmptyState } from "@/components/empty-state";
import { Box, Note } from "@/components/mobile";
import { PdfButtons } from "@/components/pdf-buttons";
import { DetailSkeleton, LoadError } from "@/components/states";
import { dateAr, egp } from "@/lib/api-client";
import { useData } from "@/lib/use-data";
import { useMerchant } from "../shell";
import { PageHead } from "../top-bar";

type Move = { type: "order" | "payment"; id: string; label: string; at: string | null; amount: number; status: string; rejectReason?: string | null };
type Statement = { due: number; paid: number; pending: number; balance: number; moves: Move[] };

const PAY_NOTE: Record<string, [string, string]> = {
  approved: ["اتأكدت", "text-ok"],
  pending: ["مستنية موافقة الأدمن", "text-warn"],
  rejected: ["اترفضت", "text-muted line-through"],
};

export default function WalletPage() {
  const { home } = useMerchant();
  const { data, error, loading, reload } = useData<Statement>("/api/merchant/statement");

  return (
    <>
      <PageHead title="محفظتي" />
      <div className="flex flex-col gap-3">
        {error && <LoadError message={error} onRetry={reload} busy={loading} />}
        {!data && !error && <DetailSkeleton />}
        {data && (
          <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[380px_1fr] lg:items-start lg:gap-6">
            <div className="flex flex-col gap-3 lg:sticky lg:top-24">
            <ArchCard className="flex flex-col gap-1">
              <span className="text-sm opacity-85">{data.balance < 0 ? "ليك عند الشركة" : "الباقي عليك"}</span>
              <strong className="text-4xl font-extrabold">{egp(Math.abs(data.balance))}</strong>
              {home?.creditLimit != null && (
                <div className="mt-2 flex flex-col gap-0.5 text-[13px] text-white/85">
                  <span>
                    المتاح ليك: <b className="text-white">{egp(home.available)}</b> من {egp(home.creditLimit)}
                  </span>
                  {home.openOrders > 0 && <span>أوردرات لسه ما اتجهزتش: {egp(home.openOrders)}</span>}
                </div>
              )}
            </ArchCard>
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
            <PdfButtons path="/api/merchant/statement/pdf" name="statement" label="كشف حساب PDF" />
            </div>
            <div className="flex min-w-0 flex-col gap-3">
            <h2 className="mt-1 text-xl font-extrabold lg:mt-0">التحويلات</h2>
            {!data.moves.length && (
              <EmptyState art="wallet" title="لسه مفيش حركات" action={{ href: "/merchant/products", label: "تصفّح المنتجات" }}>
                أول ما أوردر يتجهز أو تدفع دفعة، هتظهر هنا.
              </EmptyState>
            )}
            {data.moves.map((m) => {
              const isPay = m.type === "payment";
              const [note, color] = isPay ? (PAY_NOTE[m.status] ?? PAY_NOTE.pending) : ["قيمة اللي اتجهز", "text-ink"];
              const row = (
                <>
                  <div className="flex flex-col">
                    <strong className="text-sm">{m.label}</strong>
                    <span className="text-xs text-muted">
                      {dateAr(m.at)} · {note}
                    </span>
                    {m.rejectReason && <span className="mt-1 rounded-lg bg-red-50 px-2 py-1 text-[13px] font-bold text-red-700">سبب الرفض: {m.rejectReason}</span>}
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
            </div>
          </div>
        )}
      </div>
    </>
  );
}

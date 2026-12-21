"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Box, Center, MBtn, MobileHeader, Note, Stepper, UNIT_AR } from "@/components/mobile";
import { api, ApiClientError, egp, num } from "@/lib/api-client";
import { useData } from "@/lib/use-data";
import type { Catalog } from "../catalog-ui";
import { useMerchant, useSub } from "../shell";
import { useQuote } from "../use-quote";

export default function CartPage() {
  const { cart, setCart, clearCart, home, reloadHome } = useMerchant();
  const sub = useSub();
  const router = useRouter();
  const { data } = useData<Catalog>("/api/merchant/catalog");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const byId = new Map((data?.products ?? []).map((p) => [p.id, p]));
  const lines = cart.lines.map((l, i) => ({ ...l, i, p: byId.get(l.productId) }));
  const missing = data ? lines.filter((l) => !l.p) : [];
  // Every total on this page comes from the server.
  const { quote, fresh } = useQuote(cart.lines);
  const qLine = (i: number) => {
    const q = quote?.lines[i];
    return q && q.available && q.productId === cart.lines[i]?.productId && q.unit === cart.lines[i]?.unit ? q : null;
  };
  const dim = fresh ? "" : "opacity-50";
  // Lines of one product over its per-order maximum (all units added up, checked by the server).
  const overMax = quote?.lines.some((q) => q.available && q.aboveMax) ?? false;
  const editing = cart.editingOrderId;

  const setQty = (i: number, qty: number) => setCart((c) => ({ ...c, lines: c.lines.map((x, j) => (j === i ? { ...x, qty } : x)) }));
  const remove = (i: number) => setCart((c) => ({ ...c, lines: c.lines.filter((_, j) => j !== i) }));

  async function checkout() {
    setBusy(true);
    setErr(null);
    try {
      const payload = { items: cart.lines, notes: cart.notes || null };
      const res = editing
        ? await api<{ id: string; number: number }>("PUT", `/api/merchant/orders/${editing}`, payload)
        : await api<{ id: string; number: number }>("POST", "/api/merchant/orders", payload);
      clearCart();
      reloadHome();
      router.push(`/merchant/orders/${res.id}?placed=${editing ? "edited" : "new"}`);
    } catch (e) {
      setErr((e as ApiClientError).message);
      setBusy(false);
    }
  }

  return (
    <>
      <MobileHeader title={editing ? `تعديل أوردر #${num(cart.editingNumber)}` : "السلة"} sub={sub} />
      <div className="flex flex-col gap-3 p-4">
        {editing && (
          <Note tone="brand">
            بتعدّل أوردر #{num(cart.editingNumber)}. ضيف أو شيل أصناف وبعدين دوس «حفظ التعديل».{" "}
            <button className="font-bold underline" onClick={clearCart}>
              إلغاء التعديل
            </button>
          </Note>
        )}
        {!cart.lines.length && (
          <Center>
            السلة فاضية.{" "}
            <Link href="/merchant" className="font-bold text-brand underline">
              ضيف منتجات
            </Link>
          </Center>
        )}
        {missing.length > 0 && <Note tone="bad">في {num(missing.length)} صنف في السلة مبقاش متاح. شيله عشان تكمّل.</Note>}
        {lines.map((l) => (
          <Box key={`${l.productId}:${l.unit}`} className="flex flex-col gap-2.5 p-3.5">
            <div className="flex justify-between gap-2">
              <div className="flex flex-col">
                <strong className="text-[15px]">{l.p?.name ?? "منتج مبقاش متاح"}</strong>
                <span className="text-[13px] text-muted">
                  {UNIT_AR[l.unit]}
                  {qLine(l.i) ? ` · ${egp(qLine(l.i)!.unitNet)} للوحدة` : ""}
                </span>
              </div>
              <button onClick={() => remove(l.i)} aria-label="شيل من السلة" className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#f7f2fa]">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8a3b3b" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
                </svg>
              </button>
            </div>
            {l.p && (
              <div className="flex items-center justify-between">
                <Stepper
                  value={l.qty}
                  onChange={(n) => setQty(l.i, n)}
                  min={l.p.units[l.unit].min}
                  max={(() => {
                    const m = l.p.units[l.unit].max;
                    return m != null && m >= l.p.units[l.unit].min ? m : undefined;
                  })()}
                />
                <div className={`flex flex-col items-end transition-opacity ${dim}`}>
                  {qLine(l.i) && qLine(l.i)!.origTotal > qLine(l.i)!.total && (
                    <span className="text-xs text-[#8a8396] line-through">{egp(qLine(l.i)!.origTotal)}</span>
                  )}
                  <strong className="text-base text-brand-2">{qLine(l.i) ? egp(qLine(l.i)!.total) : "…"}</strong>
                </div>
              </div>
            )}
            {qLine(l.i)?.aboveMax && <span className="text-[13px] font-bold text-bad">{qLine(l.i)!.maxMessage} قلّل الكمية عشان تكمّل.</span>}
          </Box>
        ))}
        {cart.lines.length > 0 && (
          <>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-bold">ملاحظة للمخزن (اختياري)</span>
              <textarea
                value={cart.notes}
                onChange={(e) => setCart((c) => ({ ...c, notes: e.target.value }))}
                rows={2}
                maxLength={500}
                className="rounded-2xl border border-line bg-white p-3 text-[15px] outline-none focus:border-brand-2"
              />
            </label>
            <Box className={`flex flex-col gap-2 p-4 text-[15px] transition-opacity ${dim}`}>
              <div className="flex justify-between">
                <span className="text-muted">الإجمالي قبل الخصم</span>
                <span>{quote ? egp(quote.origTotal) : "…"}</span>
              </div>
              {quote && quote.discount > 0 && (
                <div className="flex justify-between">
                  <span className="text-muted">الخصم</span>
                  <span className="text-ok">− {egp(quote.discount)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-dashed border-line pt-2 text-lg font-extrabold">
                <span>الإجمالي</span>
                <span className="text-brand-2">{quote ? egp(quote.total) : "…"}</span>
              </div>
            </Box>
            <Note>مش هتدفع دلوقتي. الأوردر هيروح للمخزن، وهتدفع حسب اللي اتجهز فعلًا.</Note>
            {home && !home.canOrder && !editing && <Note tone="bad">الحساب وصل لأقصى مبلغ مسموح. سدّد جزء من اللي عليك عشان تقدر تطلب.</Note>}
            {err && <Note tone="bad">{err}</Note>}
            <MBtn onClick={checkout} disabled={busy || missing.length > 0 || !data || overMax}>
              {busy ? "لحظة…" : editing ? `حفظ التعديل على أوردر #${num(cart.editingNumber)}` : "إتمام الطلب"}
            </MBtn>
          </>
        )}
      </div>
    </>
  );
}

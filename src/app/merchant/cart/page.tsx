"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { Box, MBtn, Note, Stepper, UNIT_AR } from "@/components/mobile";
import { api, ApiClientError, egp, num } from "@/lib/api-client";
import { ListSkeleton, LoadError } from "@/components/states";
import { toast } from "@/lib/toast";
import { useData } from "@/lib/use-data";
import { ProductArt, type Catalog } from "../catalog-ui";
import { useMerchant } from "../shell";
import { PageHead } from "../top-bar";
import { useQuote } from "../use-quote";

export default function CartPage() {
  const { cart, setCart, clearCart, reloadHome } = useMerchant();
  const router = useRouter();
  const { data, error: loadError, loading, reload } = useData<Catalog>("/api/merchant/catalog");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const byId = new Map((data?.products ?? []).map((p) => [p.id, p]));
  const lines = cart.lines.map((l, i) => ({ ...l, i, p: byId.get(l.productId) }));
  const missing = data ? lines.filter((l) => !l.p || l.p.outOfStock) : [];
  // Every total on this page comes from the server.
  const { quote, fresh, error: quoteError, retry } = useQuote(cart.lines, cart.editingOrderId);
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
      toast.ok(editing ? `التعديل على أوردر #${num(res.number)} اتحفظ.` : `أوردر #${num(res.number)} اتبعت للمخزن.`);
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
      <PageHead title={editing ? `تعديل أوردر #${num(cart.editingNumber)}` : "السلة"} sub={cart.lines.length > 0 && `${num(cart.lines.length)} صنف`} />
      <div className={cart.lines.length ? "flex flex-col gap-3 lg:grid lg:grid-cols-[1fr_360px] lg:items-start lg:gap-6" : ""}>
        <div className="flex min-w-0 flex-col gap-3">
        {editing && (
          <Note tone="brand">
            بتعدّل أوردر #{num(cart.editingNumber)}. ضيف أو شيل أصناف وبعدين دوس «حفظ التعديل».{" "}
            <button className="font-bold underline" onClick={clearCart}>
              إلغاء التعديل
            </button>
          </Note>
        )}
        {!cart.lines.length && (
          <EmptyState art="cart" title="السلة فاضية" action={{ href: "/merchant/products", label: "تصفّح المنتجات" }}>
            ضيف المنتجات اللي محتاجها، وهتلاقيها هنا جاهزة للطلب.
          </EmptyState>
        )}
        {!!cart.notice?.length && (
          <Note>
            {cart.notice.map((n) => (
              <span key={n} className="block">
                {n}
              </span>
            ))}
          </Note>
        )}
        {missing.length > 0 && <Note tone="bad">في {num(missing.length)} صنف في السلة مبقاش متاح. شيله عشان تكمّل.</Note>}
        {cart.lines.length > 0 && loadError && <LoadError message={loadError} onRetry={reload} busy={loading} />}
        {cart.lines.length > 0 && !data && !loadError && <ListSkeleton rows={cart.lines.length} />}
        {data && lines.map((l) => (
          <Box key={`${l.productId}:${l.unit}`} className="flex flex-col gap-2.5 p-3.5">
            <div className="flex items-start gap-3">
              <ProductArt name={l.p?.name ?? ""} imageUrl={l.p?.imageUrl ?? null} className="size-18 shrink-0" />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5 pt-1">
                <strong className="text-base leading-snug">{l.p?.name ?? "منتج مبقاش متاح"}</strong>
                <span className="text-[13px] text-muted">
                  {UNIT_AR[l.unit]}
                  {qLine(l.i) ? ` · ${egp(qLine(l.i)!.unitNet)} للوحدة` : ""}
                </span>
              </div>
              <button onClick={() => remove(l.i)} aria-label="شيل من السلة" className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#f7f2fa]">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8a3b3b" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
                </svg>
              </button>
            </div>
            {l.p?.outOfStock && <span className="text-[13px] font-bold text-bad">خلص من المخزن. شيله من السلة عشان تكمّل.</span>}
            {l.p && !l.p.outOfStock && (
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
                    <span className="text-xs text-red-600 line-through">{egp(qLine(l.i)!.origTotal)}</span>
                  )}
                  <strong className="text-base text-brand-2">{qLine(l.i) ? egp(qLine(l.i)!.total) : "…"}</strong>
                </div>
              </div>
            )}
            {qLine(l.i)?.aboveMax && <span className="text-[13px] font-bold text-bad">{qLine(l.i)!.maxMessage} قلّل الكمية عشان تكمّل.</span>}
          </Box>
        ))}
        </div>
        {cart.lines.length > 0 && (
          <div className="flex flex-col gap-3 lg:sticky lg:top-24">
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
                <div className="flex justify-between text-red-600">
                  <span>الخصم</span>
                  <span>− {egp(quote.discount)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-dashed border-line pt-2 text-lg font-extrabold">
                <span>الإجمالي</span>
                <span className="text-brand-2">{quote ? egp(quote.total) : "…"}</span>
              </div>
            </Box>
            <Note>مش هتدفع دلوقتي. الأوردر هيروح للمخزن، وهتدفع حسب اللي اتجهز فعلًا.</Note>
            {quote?.limitMessage && <Note tone="bad">{quote.limitMessage}</Note>}
            {quoteError && (
              <Note tone="bad">
                الإجمالي ما اتحسبش: {quoteError}{" "}
                <button className="font-bold underline" onClick={retry}>
                  حاول تاني
                </button>
              </Note>
            )}
            {err && <Note tone="bad">{err}</Note>}
            <MBtn onClick={checkout} disabled={busy || missing.length > 0 || !data || overMax || !!quote?.limitMessage}>
              {busy ? "لحظة…" : editing ? `حفظ التعديل على أوردر #${num(cart.editingNumber)}` : "إتمام الطلب"}
            </MBtn>
          </div>
        )}
      </div>
    </>
  );
}

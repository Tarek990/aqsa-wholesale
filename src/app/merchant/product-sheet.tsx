"use client";

import { useState } from "react";
import { MBtn, Note, Sheet, Stepper, UNIT_AR, type UnitKey } from "@/components/mobile";
import { egp, num } from "@/lib/api-client";
import { toast } from "@/lib/toast";
import { ProductArt, type CatalogProduct } from "./catalog-ui";
import { useMerchant } from "./shell";
import { useQuote } from "./use-quote";

export function ProductSheet({ p, onClose }: { p: CatalogProduct; onClose: () => void }) {
  const { addToCart, home, cart } = useMerchant();
  const [unit, setUnit] = useState<UnitKey>("pack");
  const [qty, setQty] = useState(p.units.pack.min);
  const u = p.units[unit];
  // The total on the button is priced by the server.
  const { quote, fresh, error, retry } = useQuote(p.outOfStock ? [] : [{ productId: p.id, unit, qty }]);
  const q = quote?.lines[0];
  const line = q?.available ? q : null;
  const dim = fresh ? "" : "opacity-50";
  const atMax = u.max != null && qty >= u.max;
  const noUnit = u.max != null && u.max < u.min; // e.g. the max is less than one carton
  return (
    <Sheet open wide onClose={onClose} title={p.name}>
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[2fr_3fr] lg:items-start lg:gap-7">
        <ProductArt name={p.name} imageUrl={p.imageUrl} className="h-40 w-full lg:sticky lg:top-0 lg:aspect-square lg:h-auto" />
        <div className="flex min-w-0 flex-col gap-4">
        {p.outOfStock && <Note tone="bad">المنتج ده خلص من المخزن دلوقتي، فمينفعش تطلبه. هيرجع متاح أول ما الشركة توفّره.</Note>}
        <div className="flex flex-col gap-1">
          <span className="text-sm text-muted">
            {p.categoryName}
            {p.size ? ` · مقاس ${p.size}` : ""}
          </span>
          <span className="text-[13px] text-muted">
            الكرتونة = {p.packsPerCarton.toLocaleString("ar-EG-u-nu-latn")} باكو · الباكو = {p.piecesPerPack.toLocaleString("ar-EG-u-nu-latn")} قطعة
          </span>
          {p.specialDiscount && <span className="self-start rounded-lg bg-red-50 px-2 py-0.5 text-xs font-extrabold text-red-600">خصم خاص ليك {p.discountPct.toLocaleString("ar-EG-u-nu-latn")}%</span>}
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-[15px] font-bold">اختار الوحدة</span>
          {(["carton", "pack", "piece"] as UnitKey[]).map((k) => (
            <button
              key={k}
              onClick={() => {
                const v = p.units[k];
                setUnit(k);
                setQty((q) => {
                  const n = Math.max(q, v.min);
                  return v.max != null && v.max >= v.min ? Math.min(n, v.max) : n;
                });
              }}
              aria-pressed={unit === k}
              className={`flex items-center justify-between rounded-2xl border-2 px-3.5 py-3 text-right ${unit === k ? "border-brand-2 bg-soft" : "border-soft-2 bg-white"}`}
            >
              <span className="text-[15px] font-bold">{UNIT_AR[k]}</span>
              <span className="flex items-baseline gap-2">
                {p.discountPct > 0 && <span className="text-xs text-red-600 line-through">{egp(p.units[k].price)}</span>}
                <span className="text-base font-extrabold text-brand-2">{egp(p.units[k].net)}</span>
              </span>
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between rounded-2xl border border-soft-2 bg-white px-3.5 py-3">
          <span className="text-[15px] font-bold">الكمية</span>
          <Stepper value={qty} onChange={setQty} min={u.min} max={u.max != null && u.max >= u.min ? u.max : undefined} suffix={UNIT_AR[unit]} />
        </div>
        <p className="-mt-2 text-[13px] text-muted">
          أقل كمية: {num(u.min)} {UNIT_AR[unit]}
          {u.max != null && u.max >= u.min ? ` · أقصى كمية: ${num(u.max)} ${UNIT_AR[unit]}` : ""}
        </p>
        {noUnit && <Note tone="bad">مينفعش تطلب المنتج ده بال{UNIT_AR[unit]}. أقصى كمية في الأوردر {num(p.maxPacks ?? 0)} باكو.</Note>}
        {!noUnit && atMax && <Note tone="bad">وصلت لأقصى كمية مسموحة من المنتج ده في الأوردر الواحد.</Note>}

        {/* Price summary: every number here comes from the server */}
        <div hidden={p.outOfStock} className={`${p.outOfStock ? "hidden" : "flex"} flex-col gap-2 rounded-2xl bg-soft px-3.5 py-3 text-sm transition-opacity ${dim}`}>
          <div className="flex justify-between">
            <span className="text-muted">سعر ال{UNIT_AR[unit]}</span>
            <span className="font-bold">{line ? egp(line.unitPrice) : "…"}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">الكمية</span>
            <span className="font-bold">
              {num(qty)} {UNIT_AR[unit]}
            </span>
          </div>
          {line && line.origTotal > line.total && (
            <div className="flex justify-between">
              <span className="text-red-600">الخصم ({num(p.discountPct)}%)</span>
              <span className="font-bold text-red-600">− {egp(line.origTotal - line.total)}</span>
            </div>
          )}
          <div className="flex items-baseline justify-between border-t border-soft-2 pt-2">
            <span className="text-[15px] font-bold">الإجمالي</span>
            <strong className="text-lg text-brand-2">{line ? egp(line.total) : "…"}</strong>
          </div>
        </div>

        {error && (
          <Note tone="bad">
            السعر ما اتحسبش: {error}{" "}
            <button className="font-bold underline" onClick={retry}>
              حاول تاني
            </button>
          </Note>
        )}

        {/* Stays in sight while the rest scrolls */}
        <div className="pb-safe sticky bottom-0 -mx-4 border-t border-soft-2 bg-white px-4 pt-3 lg:mx-0 lg:px-0 lg:pb-5">
          <MBtn
            disabled={(home ? !home.canOrder && !cart.editingOrderId : false) || noUnit || p.outOfStock}
            onClick={() => {
              addToCart({ productId: p.id, unit, qty });
              toast.ok(`${p.name} اتضاف للسلة.`);
              onClose();
            }}
          >
            {p.outOfStock ? "خلص من المخزن" : line ? `ضيف للسلة، ${egp(line.total)}` : "ضيف للسلة"}
          </MBtn>
        </div>
        </div>
      </div>
    </Sheet>
  );
}

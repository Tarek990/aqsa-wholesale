"use client";

import { useMemo, useState } from "react";
import { BellLink, Center, MBtn, MobileHeader, Note, Sheet, Stepper, UNIT_AR, type UnitKey } from "@/components/mobile";
import { LoadError, ProductGridSkeleton } from "@/components/states";
import { egp, num } from "@/lib/api-client";
import { toast } from "@/lib/toast";
import { useData } from "@/lib/use-data";
import { OutOfStock, ProductArt, type Catalog, type CatalogProduct } from "./catalog-ui";
import { useMerchant, useSub } from "./shell";
import { useQuote } from "./use-quote";

export default function ProductsPage() {
  const { home, cart } = useMerchant();
  const sub = useSub();
  const { data, error, loading, reload } = useData<Catalog>("/api/merchant/catalog");
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("all");
  const [open, setOpen] = useState<CatalogProduct | null>(null);

  const list = useMemo(() => {
    const needle = q.trim();
    return (data?.products ?? []).filter((p) => (cat === "all" || p.categoryId === cat) && (!needle || p.name.includes(needle) || (p.size ?? "").includes(needle)));
  }, [data, q, cat]);

  return (
    <>
      <MobileHeader title="المنتجات" sub={sub} right={<BellLink href="/merchant/notifications" unread={home?.unread ?? 0} />} />
      <div className="flex flex-col gap-3.5 p-4">
        {home && !home.canOrder && !cart.editingOrderId && (
          <Note tone="bad">
            الحساب وصل لأقصى مبلغ مسموح ({egp(home.creditLimit)}). {home.openOrders > 0 ? `منهم ${egp(home.openOrders)} أوردرات لسه ما اتجهزتش. ` : ""}{home.balance > 0 ? "سدّد جزء من اللي عليك عشان تقدر تطلب تاني." : "استنى لما تتجهز وتسدّدها، أو عدّل أوردر لسه ما بدأش تجهيزه."}
          </Note>
        )}
        <label className="flex h-12 items-center gap-2 rounded-2xl border border-[#e7e2ee] bg-white px-3.5">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#6b6478" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="دوّر على منتج" aria-label="بحث" className="flex-1 bg-transparent text-[15px] outline-none" />
        </label>
        {!!data?.categories.length && (
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
            {[{ id: "all", name: "الكل" }, ...data.categories].map((c) => (
              <button
                key={c.id}
                onClick={() => setCat(c.id)}
                aria-pressed={cat === c.id}
                className={`h-[38px] shrink-0 rounded-full border px-4 text-sm font-semibold ${cat === c.id ? "border-brand-2 bg-brand-2 text-white" : "border-line bg-white text-brand"}`}
              >
                {c.name}
              </button>
            ))}
          </div>
        )}
        {error && <LoadError message={error} onRetry={reload} busy={loading} />}
        {!data && !error && <ProductGridSkeleton />}
        {data && !list.length && <Center>{data.products.length ? "مفيش منتجات بالاسم ده." : "مفيش منتجات متاحة دلوقتي."}</Center>}
        <div className="grid grid-cols-2 gap-3">
          {list.map((p) => (
            <button key={p.id} onClick={() => setOpen(p)} className="flex flex-col gap-1.5 rounded-2xl border border-soft-2 bg-white p-2.5 text-right">
              <div className={p.outOfStock ? "w-full opacity-45" : "w-full"}>
                <ProductArt p={p} />
              </div>
              {p.outOfStock && <OutOfStock />}
              <span className="text-sm leading-snug font-bold">{p.name}</span>
              <span className="text-xs text-muted">
                {p.categoryName}
                {p.size ? ` · ${p.size}` : ""}
              </span>
              <span className="flex flex-wrap items-baseline gap-1.5">
                <span className="text-[15px] font-extrabold text-brand-2">{egp(p.units.pack.net)}</span>
                {p.discountPct > 0 && <span className="text-xs text-red-600 line-through">{egp(p.units.pack.price)}</span>}
              </span>
              <span className="text-[11px] text-muted">سعر الباكو</span>
              {p.specialDiscount && <span className="self-start rounded-lg bg-red-50 px-2 py-0.5 text-xs font-extrabold text-red-600">خصم خاص ليك {p.discountPct.toLocaleString("ar-EG-u-nu-latn")}%</span>}
            </button>
          ))}
        </div>
      </div>
      {open && <ProductSheet key={open.id} p={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function ProductSheet({ p, onClose }: { p: CatalogProduct; onClose: () => void }) {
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
    <Sheet open onClose={onClose} title={p.name}>
      <div className="flex flex-col gap-4 pb-4">
        <ProductArt p={p} big />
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
          <span className="text-sm font-bold">اختار الوحدة</span>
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

        <MBtn
          disabled={(home ? !home.canOrder && !cart.editingOrderId : false) || noUnit || p.outOfStock}
          onClick={() => {
            addToCart({ productId: p.id, unit, qty });
            toast.ok(`${p.name} اتضاف للسلة.`);
            onClose();
          }}
        >
          {p.outOfStock ? "خلص من المخزن" : "ضيف للسلة"}
        </MBtn>
      </div>
    </Sheet>
  );
}

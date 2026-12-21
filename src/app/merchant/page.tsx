"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { BellLink, Center, MBtn, MobileHeader, Note, Sheet, Stepper, UNIT_AR, type UnitKey } from "@/components/mobile";
import { egp } from "@/lib/api-client";
import { useData } from "@/lib/use-data";
import { ProductArt, type Catalog, type CatalogProduct } from "./catalog-ui";
import { useMerchant, useSub } from "./shell";
import { useQuote } from "./use-quote";

export default function ProductsPage() {
  const { home } = useMerchant();
  const sub = useSub();
  const { data, error } = useData<Catalog>("/api/merchant/catalog");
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
        {home && !home.canOrder && (
          <Note tone="bad">
            الحساب وصل لأقصى مبلغ مسموح ({egp(home.creditLimit)}). سدّد جزء من اللي عليك عشان تقدر تطلب تاني.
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
        {error && <Center>{error}</Center>}
        {!data && !error && <Center>جاري التحميل…</Center>}
        {data && !list.length && <Center>{data.products.length ? "مفيش منتجات بالاسم ده." : "مفيش منتجات متاحة دلوقتي."}</Center>}
        <div className="grid grid-cols-2 gap-3">
          {list.map((p) => (
            <button key={p.id} onClick={() => setOpen(p)} className="flex flex-col gap-1.5 rounded-2xl border border-soft-2 bg-white p-2.5 text-right">
              <ProductArt p={p} />
              <span className="text-sm leading-snug font-bold">{p.name}</span>
              <span className="text-xs text-muted">
                {p.categoryName}
                {p.size ? ` · ${p.size}` : ""}
              </span>
              <span className="flex flex-wrap items-baseline gap-1.5">
                <span className="text-[15px] font-extrabold text-brand-2">{egp(p.units.pack.net)}</span>
                {p.discountPct > 0 && <span className="text-xs text-[#8a8396] line-through">{egp(p.units.pack.price)}</span>}
              </span>
              <span className="text-[11px] text-muted">سعر الباكو</span>
              {p.specialDiscount && <span className="self-start rounded-lg bg-warn-bg px-2 py-0.5 text-xs font-extrabold text-warn">خصم خاص ليك {p.discountPct.toLocaleString("ar-EG-u-nu-latn")}%</span>}
            </button>
          ))}
        </div>
      </div>
      {open && <ProductSheet key={open.id} p={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function ProductSheet({ p, onClose }: { p: CatalogProduct; onClose: () => void }) {
  const { addToCart, home } = useMerchant();
  const router = useRouter();
  const [unit, setUnit] = useState<UnitKey>("pack");
  const [qty, setQty] = useState(p.units.pack.min);
  const u = p.units[unit];
  // The total on the button is priced by the server.
  const { quote, fresh } = useQuote([{ productId: p.id, unit, qty }]);
  const q = quote?.lines[0];
  const lineTotal = fresh && q?.available ? q.total : null;
  return (
    <Sheet open onClose={onClose} title={p.name}>
      <div className="flex flex-col gap-4 pb-4">
        <ProductArt p={p} big />
        <div className="flex flex-col gap-1">
          <span className="text-sm text-muted">
            {p.categoryName}
            {p.size ? ` · مقاس ${p.size}` : ""}
          </span>
          <span className="text-[13px] text-muted">
            الكرتونة = {p.packsPerCarton.toLocaleString("ar-EG-u-nu-latn")} باكو · الباكو = {p.piecesPerPack.toLocaleString("ar-EG-u-nu-latn")} قطعة
          </span>
          {p.specialDiscount && <span className="self-start rounded-lg bg-warn-bg px-2 py-0.5 text-xs font-extrabold text-warn">خصم خاص ليك {p.discountPct.toLocaleString("ar-EG-u-nu-latn")}%</span>}
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-bold">اختار الوحدة</span>
          {(["carton", "pack", "piece"] as UnitKey[]).map((k) => (
            <button
              key={k}
              onClick={() => {
                setUnit(k);
                setQty((q) => Math.max(q, p.units[k].min));
              }}
              aria-pressed={unit === k}
              className={`flex items-center justify-between rounded-2xl border-2 px-3.5 py-3 text-right ${unit === k ? "border-brand-2 bg-soft" : "border-soft-2 bg-white"}`}
            >
              <span className="text-[15px] font-bold">{UNIT_AR[k]}</span>
              <span className="flex items-baseline gap-2">
                {p.discountPct > 0 && <span className="text-xs text-[#8a8396] line-through">{egp(p.units[k].price)}</span>}
                <span className="text-base font-extrabold text-brand-2">{egp(p.units[k].net)}</span>
              </span>
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between rounded-2xl border border-soft-2 bg-white px-3.5 py-3">
          <span className="text-[15px] font-bold">الكمية</span>
          <Stepper value={qty} onChange={setQty} min={u.min} suffix={UNIT_AR[unit]} />
        </div>
        <p className="text-[13px] text-muted">أقل كمية: {u.min.toLocaleString("ar-EG-u-nu-latn")} {UNIT_AR[unit]}</p>
        <MBtn
          disabled={home ? !home.canOrder : false}
          onClick={() => {
            addToCart({ productId: p.id, unit, qty });
            router.push("/merchant/cart");
          }}
        >
          ضيف للسلة{lineTotal != null ? ` · ${egp(lineTotal)}` : ""}
        </MBtn>
      </div>
    </Sheet>
  );
}

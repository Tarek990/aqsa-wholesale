"use client";

import type { ReactNode } from "react";
import { Icon } from "@/components/icons";
import { qtyAr, type UnitKey } from "@/components/mobile";
import { egp, num } from "@/lib/api-client";
import { toast } from "@/lib/toast";
import { useMerchant } from "./shell";

export type UnitInfo = { price: number; net: number; min: number; max: number | null };
export type CatalogProduct = {
  id: string;
  name: string;
  size: string | null;
  imageUrl: string | null;
  categoryId: string;
  categoryName: string;
  piecesPerPack: number;
  packsPerCarton: number;
  minPacks: number;
  maxPacks: number | null;
  discountPct: number;
  specialDiscount: boolean;
  outOfStock: boolean;
  units: Record<UnitKey, UnitInfo>;
};
export type Catalog = { discountPct: number; categories: { id: string; name: string }[]; products: CatalogProduct[] };

/* ───── Pictures ───── */

// A drawing for products without a photo, picked from the product's name.
const DRAWINGS: Record<string, { bg: string; art: ReactNode }> = {
  notebook: {
    bg: "#efe9f6",
    art: (
      <>
        <rect x="30" y="20" width="62" height="82" rx="5" fill="#c9b3e0" transform="rotate(6 61 61)" />
        <rect x="26" y="18" width="62" height="82" rx="5" fill="#5e2b8c" />
        <path d="M26 23a5 5 0 0 1 5-5h9v82h-9a5 5 0 0 1-5-5z" fill="#2a1240" />
        <rect x="48" y="32" width="32" height="18" rx="3" fill="#fff" />
        <path d="M53 39h22M53 44h14" stroke="#c9b3e0" strokeWidth="2.5" strokeLinecap="round" />
      </>
    ),
  },
  pen: {
    bg: "#e3f4f1",
    art: (
      <g transform="rotate(38 60 60)">
        <rect x="40" y="16" width="13" height="70" rx="3" fill="#0f6b63" />
        <path d="M40 86h13l-6.5 16z" fill="#2a1240" />
        <rect x="40" y="26" width="13" height="7" fill="#e3b341" />
        <rect x="66" y="16" width="13" height="70" rx="3" fill="#e3b341" />
        <path d="M66 86h13l-6.5 16z" fill="#f0d794" />
        <path d="M70 95h5l-2.5 7z" fill="#2a1240" />
        <rect x="66" y="16" width="13" height="9" rx="3" fill="#c46a6a" />
      </g>
    ),
  },
  ruler: {
    bg: "#fff4d6",
    art: (
      <g transform="rotate(-35 60 60)">
        <rect x="12" y="45" width="96" height="30" rx="4" fill="#e3b341" />
        <path d="M22 45v12M32 45v8M42 45v12M52 45v8M62 45v12M72 45v8M82 45v12M92 45v8" stroke="#7a5600" strokeWidth="2.5" />
      </g>
    ),
  },
  paper: {
    bg: "#e9eef6",
    art: (
      <>
        <rect x="34" y="16" width="58" height="78" rx="3" fill="#cfd6e4" />
        <rect x="29" y="21" width="58" height="78" rx="3" fill="#e2e7f0" />
        <rect x="24" y="26" width="58" height="78" rx="3" fill="#fff" />
        <path d="M34 42h38M34 53h38M34 64h38M34 75h24" stroke="#9fabc4" strokeWidth="3" strokeLinecap="round" />
      </>
    ),
  },
  box: {
    bg: "#f3eee3",
    art: (
      <>
        <path d="M60 20l38 18v42L60 100 22 80V38z" fill="#d8b25a" />
        <path d="M60 56l38-18v42l-38 20z" fill="#b98d38" />
        <path d="M60 20l38 18-38 18-38-18z" fill="#f0d794" />
        <path d="M41 29l38 18v13" fill="none" stroke="#5e2b8c" strokeWidth="6" />
      </>
    ),
  },
};
function drawingFor(name: string) {
  if (/مسطر[ةه]|هندس|منقل|برجل/.test(name)) return DRAWINGS.ruler;
  if (/كشكول|كشاكيل|كراس|نوت|دفتر|اجند|أجند/.test(name)) return DRAWINGS.notebook;
  if (/قلم|أقلام|اقلام|رصاص|جاف|ماركر/.test(name)) return DRAWINGS.pen;
  if (/ورق|رزم|امتحان|فلوسكاب/.test(name)) return DRAWINGS.paper;
  return DRAWINGS.box;
}

export function ProductArt({ name, imageUrl, className = "aspect-square w-full" }: { name: string; imageUrl: string | null; className?: string }) {
  if (imageUrl)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={imageUrl} alt={name} loading="lazy" className={`rounded-xl bg-white object-contain ${className}`} />;
  const d = drawingFor(name);
  return (
    <span className={`grid place-items-center overflow-hidden rounded-xl ${className}`} style={{ background: d.bg }}>
      <svg viewBox="0 0 120 120" className="size-[72%]" aria-hidden="true">
        {d.art}
      </svg>
    </span>
  );
}

/* ───── Product card ───── */

const pct = (n: number) => `${n.toLocaleString("ar-EG-u-nu-latn")}%`;

export function ProductCard({ p, onOpen, className = "" }: { p: CatalogProduct; onOpen: (p: CatalogProduct) => void; className?: string }) {
  const { home, cart, addToCart } = useMerchant();
  const u = p.units.pack;
  const inCart = cart.lines.find((l) => l.productId === p.id && l.unit === "pack")?.qty ?? 0;

  // One tap adds the smallest allowed amount, then one pack at a time. Anything unusual opens the product.
  function quickAdd() {
    const add = inCart ? 1 : u.min;
    const blocked = !home || (!home.canOrder && !cart.editingOrderId);
    if (blocked || (u.max != null && inCart + add > u.max)) return onOpen(p);
    addToCart({ productId: p.id, unit: "pack", qty: add });
    toast.ok(`${p.name}: بقى في السلة ${qtyAr(inCart + add, "pack")}.`);
  }

  return (
    <article className={`relative flex flex-col rounded-2xl border border-soft-2 bg-white p-2.5 transition-shadow hover:shadow-[0_6px_20px_rgb(42_18_64/0.1)] ${className}`}>
      <div className={`relative ${p.outOfStock ? "opacity-45" : ""}`}>
        <ProductArt name={p.name} imageUrl={p.imageUrl} />
      </div>
      {p.discountPct > 0 && !p.outOfStock && <span className="absolute top-2.5 right-2.5 rounded-tr-xl rounded-bl-xl bg-red-600 px-2.5 py-1 text-xs font-extrabold text-white">خصم {pct(p.discountPct)}</span>}
      {p.outOfStock && <span className="absolute top-2.5 right-2.5 rounded-tr-xl rounded-bl-xl bg-[#3a3344] px-2.5 py-1 text-xs font-extrabold text-white">خلص من المخزن</span>}
      <div className="flex flex-1 flex-col pt-2.5">
        <h3 className="line-clamp-2 text-[15px] leading-snug font-bold">
          {/* The whole card opens the product; the add button sits above this link area. */}
          <button type="button" onClick={() => onOpen(p)} className="text-right after:absolute after:inset-0 after:rounded-2xl">
            {p.name}
          </button>
        </h3>
        {p.size && <span className="mt-0.5 text-[13px] text-muted">مقاس {p.size}</span>}
        {p.specialDiscount && <span className="mt-1 text-[13px] font-bold text-red-600">خصم خاص ليك</span>}
        <div className="mt-auto flex items-end justify-between gap-1 pt-2">
          <div className="flex min-w-0 flex-col">
            {p.discountPct > 0 && <s className="text-xs text-red-600">{egp(u.price)}</s>}
            <strong className="text-[17px] leading-tight font-extrabold text-brand-2">{egp(u.net)}</strong>
            <span className="text-xs text-muted">للباكو</span>
          </div>
          {!p.outOfStock && (
            <button
              type="button"
              onClick={quickAdd}
              aria-label={inCart ? `زوّد ${p.name}، في السلة ${qtyAr(inCart, "pack")}` : `ضيف ${p.name} للسلة`}
              className={`relative z-[1] grid h-11 min-w-11 shrink-0 place-items-center rounded-xl px-2 text-base font-extrabold transition active:scale-95 ${inCart ? "bg-teal text-white" : "bg-brand-2 text-white"}`}
            >
              {inCart ? num(inCart) : <Icon name="plus" size={22} />}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export const PRODUCT_GRID = "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 lg:gap-4 xl:grid-cols-5";

// Said on top of the shop when the merchant reached his limit.
export function limitText(home: { creditLimit: number | null; openOrders: number; balance: number }) {
  return `الحساب وصل لأقصى مبلغ مسموح (${egp(home.creditLimit)}). ${home.openOrders > 0 ? `منهم ${egp(home.openOrders)} أوردرات لسه ما اتجهزتش. ` : ""}${home.balance > 0 ? "سدّد جزء من اللي عليك عشان تقدر تطلب تاني." : "استنى لما تتجهز وتسدّدها، أو عدّل أوردر لسه ما بدأش تجهيزه."}`;
}

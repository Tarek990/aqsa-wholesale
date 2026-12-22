"use client";

import type { UnitKey } from "@/components/mobile";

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

const TINTS = [
  ["#eee8f5", "#5e2b8c"],
  ["#e3f4f1", "#0f6b63"],
  ["#fff4d6", "#7a5600"],
];

export const OutOfStock = () => <span className="self-start rounded-lg bg-[#3a3344] px-2 py-0.5 text-xs font-extrabold text-white">خلص من المخزن</span>;

export function ProductArt({ p, big }: { p: Pick<CatalogProduct, "id" | "imageUrl" | "name">; big?: boolean }) {
  const [bg, ink] = TINTS[p.id.charCodeAt(0) % TINTS.length];
  if (p.imageUrl)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={p.imageUrl} alt={p.name} className={`${big ? "h-48" : "h-24"} w-full rounded-xl object-cover`} />;
  return (
    <div className={`${big ? "h-44" : "h-24"} grid place-items-center rounded-xl`} style={{ background: bg }}>
      <svg width={big ? 84 : 44} height={big ? 84 : 44} viewBox="0 0 24 24" fill="none" stroke={ink} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5z" />
        <path d="M9 3v18" />
        <path d="M12 8h4M12 12h4" />
      </svg>
    </div>
  );
}

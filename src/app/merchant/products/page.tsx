"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { Note } from "@/components/mobile";
import { LoadError, ProductGridSkeleton } from "@/components/states";
import { num } from "@/lib/api-client";
import { useData } from "@/lib/use-data";
import { limitText, PRODUCT_GRID, ProductCard, type Catalog, type CatalogProduct } from "../catalog-ui";
import { ProductSheet } from "../product-sheet";
import { useMerchant } from "../shell";
import { PageHead } from "../top-bar";

// Arabic is typed in many ways: treat أ/ا, ة/ه, ى/ي and both kinds of digits as the same letter.
const plain = (s: string) =>
  s
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));

export default function ProductsPage() {
  const { home, cart, q, setQ } = useMerchant();
  const router = useRouter();
  const cat = useSearchParams().get("cat") ?? "all";
  const { data, error, loading, reload } = useData<Catalog>("/api/merchant/catalog");
  const [open, setOpen] = useState<CatalogProduct | null>(null);

  const list = useMemo(() => {
    const words = plain(q).split(/\s+/).filter(Boolean);
    return (data?.products ?? []).filter((p) => {
      const text = plain(`${p.name} ${p.size ?? ""} ${p.categoryName}`);
      return (cat === "all" || p.categoryId === cat) && words.every((w) => text.includes(w));
    });
  }, [data, q, cat]);
  const pick = (id: string) => router.replace(id === "all" ? "/merchant/products" : `/merchant/products?cat=${id}`, { scroll: false });
  const title = data?.categories.find((c) => c.id === cat)?.name ?? "كل المنتجات";

  return (
    <>
      <PageHead title={title} sub={data && (q.trim() ? `${num(list.length)} نتيجة لـ «${q.trim()}»` : `${num(list.length)} منتج`)} />
      <div className="flex flex-col gap-4">
        {home && !home.canOrder && !cart.editingOrderId && <Note tone="bad">{limitText(home)}</Note>}
        {!!data?.categories.length && (
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:flex-wrap lg:px-0">
            {[{ id: "all", name: "الكل" }, ...data.categories].map((c) => (
              <button
                key={c.id}
                onClick={() => pick(c.id)}
                aria-pressed={cat === c.id}
                className={`h-11 shrink-0 rounded-xl border px-4 text-[15px] font-bold ${cat === c.id ? "border-brand-2 bg-brand-2 text-white" : "border-line bg-white text-brand hover:bg-soft"}`}
              >
                {c.name}
              </button>
            ))}
          </div>
        )}
        {error && <LoadError message={error} onRetry={reload} busy={loading} />}
        {!data && !error && <ProductGridSkeleton />}
        {data && !data.products.length && (
          <EmptyState art="orders" title="مفيش منتجات متاحة دلوقتي">
            أول ما الشركة تنزّل منتجات هتلاقيها هنا.
          </EmptyState>
        )}
        {data && !!data.products.length && !list.length && (
          <EmptyState
            art="search"
            title={q.trim() ? `مفيش نتايج لـ «${q.trim()}»` : "مفيش منتجات في القسم ده دلوقتي"}
            action={{
              label: "شوف كل المنتجات",
              onClick: () => {
                setQ("");
                pick("all");
              },
            }}
          >
            {q.trim() ? "جرّب كلمة أقصر، أو شوف كل المنتجات." : "شوف باقي الأقسام."}
          </EmptyState>
        )}
        <div className={PRODUCT_GRID}>
          {list.map((p) => (
            <ProductCard key={p.id} p={p} onOpen={setOpen} />
          ))}
        </div>
      </div>
      {open && <ProductSheet key={open.id} p={open} onClose={() => setOpen(null)} />}
    </>
  );
}

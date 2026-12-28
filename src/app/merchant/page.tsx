"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { EmptyState } from "@/components/empty-state";
import { Icon } from "@/components/icons";
import { Note, qtyAr, type UnitKey } from "@/components/mobile";
import { LoadError, ProductGridSkeleton } from "@/components/states";
import { dateAr, egp, num } from "@/lib/api-client";
import { useData } from "@/lib/use-data";
import { limitText, PRODUCT_GRID, ProductArt, ProductCard, type Catalog, type CatalogProduct } from "./catalog-ui";
import { Hero } from "./hero";
import { ProductSheet } from "./product-sheet";
import { ReorderButton } from "./reorder";
import { useMerchant } from "./shell";
import { StatusPill } from "./status";

type LastOrder = {
  id: string;
  number: number;
  displayStatus: string;
  createdAt: string;
  amount: number;
  lines: { id: string; name: string; imageUrl: string | null; unit: UnitKey; qty: number }[];
};

export default function HomePage() {
  const { home, cart } = useMerchant();
  const { data, error, loading, reload } = useData<Catalog>("/api/merchant/catalog");
  const { data: last } = useData<LastOrder | null>("/api/merchant/orders/last");
  const [open, setOpen] = useState<CatalogProduct | null>(null);

  const products = data?.products ?? [];
  const byCategory = (data?.categories ?? []).map((c) => ({ ...c, products: products.filter((p) => p.categoryId === c.id) }));
  const special = products.filter((p) => p.specialDiscount && !p.outOfStock);
  // A small shop shows everything at once; a big one shows a shelf for each category.
  const small = products.length <= 12;

  return (
    <>
      <div className="flex flex-col gap-6 lg:gap-10">
        <Hero name={home?.name ?? null} discountPct={home?.discountPct ?? 0} />
        {home && !home.canOrder && !cart.editingOrderId && <Note tone="bad">{limitText(home)}</Note>}
        {last && <LastOrderCard o={last} />}

        {error && <LoadError message={error} onRetry={reload} busy={loading} />}
        {!data && !error && <ProductGridSkeleton />}
        {data && !products.length && (
          <EmptyState art="orders" title="مفيش منتجات متاحة دلوقتي">
            أول ما الشركة تنزّل منتجات هتلاقيها هنا.
          </EmptyState>
        )}

        {byCategory.length > 1 && (
          <Section title="الأقسام">
            <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 lg:mx-0 lg:grid lg:grid-cols-6 lg:gap-4 lg:px-0">
              {byCategory.map((c) => {
                const face = c.products.find((p) => p.imageUrl) ?? c.products[0];
                return (
                  <Link key={c.id} href={`/merchant/products?cat=${c.id}`} className="group flex w-26 shrink-0 flex-col items-center gap-2 text-center lg:w-auto">
                    {/* Arched windows, like the hero */}
                    <span className="block h-28 w-full overflow-hidden rounded-t-full rounded-b-xl border border-soft-2 bg-white transition group-hover:border-brand-2 lg:h-48">
                      <ProductArt name={face?.imageUrl ? face.name : `${c.name} ${face?.name ?? ""}`} imageUrl={face?.imageUrl ?? null} className="size-full rounded-none pt-3" />
                    </span>
                    <strong className="line-clamp-2 text-[15px] leading-snug">{c.name}</strong>
                  </Link>
                );
              })}
            </div>
          </Section>
        )}

        {!small && special.length > 0 && <Shelf title="خصومات خاصة ليك" products={special} onOpen={setOpen} />}
        {small && products.length > 0 && (
          <Section title="المنتجات" more="/merchant/products">
            <div className={PRODUCT_GRID}>
              {products.map((p) => (
                <ProductCard key={p.id} p={p} onOpen={setOpen} />
              ))}
            </div>
          </Section>
        )}
        {!small && byCategory.map((c) => <Shelf key={c.id} title={c.name} more={`/merchant/products?cat=${c.id}`} products={c.products} onOpen={setOpen} />)}

        <HowItWorks phone={home?.payTo.supportPhone ?? ""} />
      </div>
      {open && <ProductSheet key={open.id} p={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function Section({ title, more, children }: { title: string; more?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3.5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-extrabold lg:text-2xl">{title}</h2>
        {more && (
          <Link href={more} className="flex h-11 items-center gap-1 text-[15px] font-bold text-brand-2">
            شوف الكل
            <Icon name="chevron" size={17} />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

// One row of products: slides sideways on phones, five in a row on computers.
function Shelf({ title, more, products, onOpen }: { title: string; more?: string; products: CatalogProduct[]; onOpen: (p: CatalogProduct) => void }) {
  return (
    <Section title={title} more={more}>
      <div className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 lg:mx-0 lg:grid lg:grid-cols-5 lg:gap-4 lg:px-0 lg:[&>*:nth-child(n+6)]:hidden">
        {products.slice(0, 10).map((p) => (
          <ProductCard key={p.id} p={p} onOpen={onOpen} className="w-42 shrink-0 snap-start lg:w-auto" />
        ))}
      </div>
    </Section>
  );
}

function LastOrderCard({ o }: { o: LastOrder }) {
  const [first, ...rest] = o.lines;
  const more = o.lines.length - 4;
  return (
    <section aria-label="آخر أوردر" className="rounded-3xl border border-soft-2 bg-white p-4 lg:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-extrabold">آخر أوردر ليك</h2>
        <StatusPill s={o.displayStatus} />
      </div>
      <div className="mt-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-4">
        <Link href={`/merchant/orders/${o.id}`} className="flex min-w-0 flex-1 items-center gap-3 lg:gap-5">
          {/* Phones: one picture and a count. Computers: up to four pictures. */}
          <span className="flex shrink-0 gap-2">
            <span className="relative">
              <ProductArt name={first?.name ?? ""} imageUrl={first?.imageUrl ?? null} className="size-16 border border-soft-2" />
              {rest.length > 0 && <span dir="ltr" className="absolute -bottom-1 -left-1 grid h-6 min-w-6 place-items-center rounded-full bg-brand-2 px-1.5 text-xs font-extrabold text-white lg:hidden">+{num(rest.length)}</span>}
            </span>
            {rest.slice(0, 3).map((l) => (
              <ProductArt key={l.id} name={l.name} imageUrl={l.imageUrl} className="hidden size-16 border border-soft-2 lg:grid" />
            ))}
            {more > 0 && <span dir="ltr" className="hidden size-16 place-items-center rounded-xl bg-soft-2 text-base font-extrabold text-brand lg:grid">+{num(more)}</span>}
          </span>
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="line-clamp-2 text-[15px] leading-snug font-bold">{o.lines.map((l) => `${l.name} (${qtyAr(l.qty, l.unit)})`).join("، ")}</span>
            <span className="text-sm text-muted">
              أوردر #{num(o.number)}، {dateAr(o.createdAt)}، {egp(o.amount)}
            </span>
          </span>
        </Link>
        <ReorderButton id={o.id} number={o.number} className="h-[52px] shrink-0 rounded-2xl bg-brand-2 px-10 text-base text-white" />
      </div>
    </section>
  );
}

const STEPS = [
  ["اطلب اللي محتاجه", "بالقطعة أو الباكو أو الكرتونة، والسعر قدامك بعد خصمك. مفيش دفع وقت الطلب."],
  ["المخزن يجهّز الأوردر", "بيوصلك إشعار أول ما يتجهز. ولو في صنف ناقص، مش بيتحسب عليك."],
  ["ادفع على اللي اتجهز", "كله مرة واحدة أو على دفعات. ارفع صورة الوصل، وحسابك بيتحدّث بعد المراجعة."],
];

function HowItWorks({ phone }: { phone: string }) {
  return (
    <section className="rounded-3xl bg-soft-2 p-5 lg:p-8">
      <h2 className="text-xl font-extrabold lg:text-2xl">إزاي بنشتغل معاك</h2>
      <ol className="mt-5 grid gap-5 lg:grid-cols-3 lg:gap-8">
        {STEPS.map(([title, text], i) => (
          <li key={title} className="flex gap-3.5">
            <span className="grid h-13 w-11 shrink-0 place-items-center rounded-t-full rounded-b-lg bg-brand-2 pt-1.5 text-lg font-extrabold text-white" aria-hidden="true">
              {num(i + 1)}
            </span>
            <div className="flex flex-col gap-1">
              <strong className="text-base">{title}</strong>
              <p className="text-[15px] leading-relaxed text-muted">{text}</p>
            </div>
          </li>
        ))}
      </ol>
      {phone && (
        <a href={`tel:${phone}`} className="mt-6 flex h-[52px] items-center justify-center gap-2.5 rounded-2xl bg-white px-6 text-[15px] font-bold text-brand lg:inline-flex">
          <Icon name="phone" />
          محتاج مساعدة؟ كلّم الشركة <span dir="ltr">{phone}</span>
        </a>
      )}
    </section>
  );
}

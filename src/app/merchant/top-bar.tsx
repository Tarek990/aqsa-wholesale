"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand";
import { Icon, type IconName } from "@/components/icons";
import { num } from "@/lib/api-client";
import { useMerchant } from "./shell";

export type NavItem = { href: string; label: string; icon: IconName; active: boolean };

const Count = ({ n, className = "" }: { n: number; className?: string }) =>
  n > 0 ? <span className={`grid h-5 min-w-5 place-items-center rounded-full bg-stone px-1 text-[11px] font-extrabold text-[#2b1e00] ${className}`}>{n > 99 ? "99+" : num(n)}</span> : null;

// The shop's header on every page: logo, search, notifications; on computers also the menu and the cart.
export function TopBar({ nav, searchOnPhone, onProducts }: { nav: NavItem[]; searchOnPhone: boolean; onProducts: boolean }) {
  const { home, cart, q, setQ } = useMerchant();
  const router = useRouter();
  const goToProducts = () => !onProducts && router.push("/merchant/products");
  const unread = home?.unread ?? 0;
  const lines = cart.lines.length;
  return (
    <header className="no-print sticky top-0 z-20 bg-night text-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-2.5 lg:flex-nowrap lg:py-3">
        <Link href="/merchant" className="flex items-center gap-2.5">
          <Logo size={42} />
          <span className="font-display text-2xl leading-none">الأقصى</span>
        </Link>
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            goToProducts();
            (document.activeElement as HTMLElement | null)?.blur(); // closes the phone keyboard
          }}
          className={`order-last w-full lg:order-none lg:block lg:w-auto lg:flex-1 ${searchOnPhone ? "" : "hidden"}`}
        >
          <label className="flex h-12 items-center gap-2 rounded-xl bg-white px-3.5 text-ink focus-within:ring-3 focus-within:ring-[#23a596]">
            <Icon name="search" className="text-muted" />
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                if (e.target.value) goToProducts();
              }}
              enterKeyHint="search"
              placeholder="دوّر على كشكول، قلم، ورق…"
              aria-label="دوّر على منتج"
              className="min-w-0 flex-1 bg-transparent text-base outline-none!"
            />
          </label>
        </form>
        <nav className="hidden items-center lg:flex" aria-label="القايمة">
          {nav
            .filter((n) => n.href !== "/merchant/cart")
            .map((n) => (
              <Link key={n.href} href={n.href} aria-current={n.active ? "page" : undefined} className={`rounded-xl px-3 py-2.5 text-[15px] font-bold ${n.active ? "bg-white/15 text-white" : "text-white/80 hover:text-white"}`}>
                {n.label}
              </Link>
            ))}
        </nav>
        <div className="ms-auto flex items-center gap-2 lg:ms-0">
          <Link href="/merchant/notifications" aria-label={unread ? `الإشعارات، ${unread} جديد` : "الإشعارات"} className="relative grid size-11 place-items-center rounded-xl bg-white/10 hover:bg-white/20">
            <Icon name="bell" size={22} />
            <Count n={unread} className="absolute -top-1 -left-1" />
          </Link>
          <Link href="/merchant/cart" className="hidden h-11 items-center gap-2 rounded-xl bg-white px-4 text-[15px] font-bold text-brand hover:bg-soft lg:flex">
            <Icon name="cart" size={22} />
            السلة
            <Count n={lines} />
          </Link>
        </div>
      </div>
    </header>
  );
}

// Title row on top of each page.
export function PageHead({ title, sub, back, children }: { title: string; sub?: ReactNode; back?: boolean | string; children?: ReactNode }) {
  const router = useRouter();
  return (
    <div className="mb-4 flex items-center gap-3 lg:mb-6">
      {back && (
        <button onClick={() => (typeof back === "string" ? router.push(back) : router.back())} aria-label="رجوع" className="grid size-11 shrink-0 place-items-center rounded-xl border border-soft-2 bg-white text-brand hover:bg-soft">
          <Icon name="back" />
        </button>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <h1 className="truncate text-2xl leading-tight font-extrabold lg:text-[28px]">{title}</h1>
        {sub && <span className="text-sm text-muted">{sub}</span>}
      </div>
      {children}
    </div>
  );
}

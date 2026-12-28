"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Icon } from "@/components/icons";
import type { UnitKey } from "@/components/mobile";
import { PushSync } from "@/components/push-card";
import { api, num } from "@/lib/api-client";
import { Footer } from "./footer";
import { TopBar, type NavItem } from "./top-bar";

export type Home = {
  name: string;
  phone: string;
  shopName: string | null;
  address: string | null;
  discountPct: number;
  balance: number;
  pending: number;
  openOrders: number;
  canOrder: boolean;
  unread: number;
  payTo: { instapay: string; wallet: string; supportPhone: string };
};

export type CartLine = { productId: string; unit: UnitKey; qty: number };
export type Cart = { lines: CartLine[]; editingOrderId: string | null; editingNumber: number | null; notes: string; notice?: string[] }; // notice: what "order again" left out or changed
const EMPTY: Cart = { lines: [], editingOrderId: null, editingNumber: null, notes: "" };

type Ctx = {
  home: Home | null;
  homeError: string | null;
  reloadHome: () => void;
  wrongRole: boolean;
  cart: Cart;
  setCart: (c: Cart | ((c: Cart) => Cart)) => void;
  addToCart: (l: CartLine) => void;
  clearCart: () => void;
  q: string; // what is typed in the search box
  setQ: (q: string) => void;
};
const MerchantCtx = createContext<Ctx | null>(null);
export const useMerchant = () => {
  const c = useContext(MerchantCtx);
  if (!c) throw new Error("useMerchant outside MerchantShell");
  return c;
};

export function MerchantShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [home, setHome] = useState<Home | null>(null);
  const [homeError, setHomeError] = useState<string | null>(null);
  const [wrongRole, setWrongRole] = useState(false);
  const [tick, setTick] = useState(0);
  const [cart, setCartState] = useState<Cart>(EMPTY);
  const [cartKey, setCartKey] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [lastPath, setLastPath] = useState(path);
  if (path !== lastPath) {
    setLastPath(path);
    if (lastPath === "/merchant/products") setQ(""); // leaving the results clears the search
  }

  useEffect(() => {
    let alive = true;
    api<Home>("GET", "/api/merchant/home")
      .then((h) => {
        if (!alive) return;
        setHome(h);
        setHomeError(null);
        const key = `aqsa_cart_${h.phone}`;
        setCartKey((k) => {
          if (k !== key) {
            try {
              const saved = JSON.parse(localStorage.getItem(key) ?? "null");
              if (saved && Array.isArray(saved.lines)) setCartState({ ...EMPTY, ...saved });
            } catch {}
          }
          return key;
        });
      })
      .catch((e) => {
        if (!alive) return;
        if (e?.status === 403) setWrongRole(true);
        else setHomeError((e as Error).message);
      });
    return () => {
      alive = false;
    };
  }, [tick, path]);

  const setCart = useCallback(
    (c: Cart | ((c: Cart) => Cart)) =>
      setCartState((prev) => {
        const next = typeof c === "function" ? c(prev) : c;
        if (cartKey) localStorage.setItem(cartKey, JSON.stringify(next));
        return next;
      }),
    [cartKey],
  );
  const addToCart = useCallback(
    (l: CartLine) =>
      setCart((c) => {
        const i = c.lines.findIndex((x) => x.productId === l.productId && x.unit === l.unit);
        const lines = i >= 0 ? c.lines.map((x, j) => (j === i ? { ...x, qty: x.qty + l.qty } : x)) : [l, ...c.lines]; // newest on top
        return { ...c, lines };
      }),
    [setCart],
  );
  const clearCart = useCallback(() => setCart(EMPTY), [setCart]);
  const reloadHome = useCallback(() => setTick((t) => t + 1), []);

  const value = useMemo(() => ({ home, homeError, reloadHome, wrongRole, cart, setCart, addToCart, clearCart, q, setQ }), [home, homeError, reloadHome, wrongRole, cart, setCart, addToCart, clearCart, q]);

  if (wrongRole)
    return (
      <div className="grid min-h-screen place-items-center p-6 text-center">
        <div className="flex flex-col items-center gap-3">
          <p className="font-bold">الحساب ده مش حساب تاجر.</p>
          <a href="/api/auth/home" className="font-bold text-brand underline">
            روح للصفحة بتاعة حسابك
          </a>
        </div>
      </div>
    );

  const is = (p: string) => path === p || (p !== "/merchant" && path.startsWith(`${p}/`));
  const onProducts = is("/merchant/products");
  const nav: NavItem[] = [
    { href: "/merchant", label: "الرئيسية", icon: "home", active: is("/merchant") },
    { href: "/merchant/products", label: "المنتجات", icon: "products", active: onProducts },
    { href: "/merchant/cart", label: "السلة", icon: "cart", active: is("/merchant/cart") },
    { href: "/merchant/orders", label: "الطلبات", icon: "orders", active: is("/merchant/orders") },
    { href: "/merchant/wallet", label: "محفظتي", icon: "wallet", active: is("/merchant/wallet") || is("/merchant/pay") },
    { href: "/merchant/account", label: "حسابي", icon: "user", active: is("/merchant/account") },
  ];
  return (
    <MerchantCtx.Provider value={value}>
      <PushSync />
      <div className="flex min-h-dvh flex-col">
      <TopBar nav={nav} searchOnPhone={is("/merchant") || onProducts} onProducts={onProducts} />
      {/* At least a full screen tall: the footer is only seen after scrolling, on every page. */}
      <main className="mx-auto min-h-dvh w-full max-w-6xl shrink-0 px-4 pt-5 pb-12 lg:pt-8 lg:pb-16">{children}</main>
      <Footer nav={nav} />
      </div>
      <PhoneNav nav={nav} count={cart.lines.length} />
    </MerchantCtx.Provider>
  );
}

// The bar at the bottom of the phone. Computers have the same links in the header.
function PhoneNav({ nav, count }: { nav: NavItem[]; count: number }) {
  return (
    <nav aria-label="القايمة" className="no-print pb-safe fixed inset-x-0 bottom-0 z-20 grid grid-cols-6 border-t border-soft-2 bg-white px-1 pt-1.5 lg:hidden">
      {nav.map((n) => (
        <Link key={n.href} href={n.href} aria-current={n.active ? "page" : undefined} className={`relative flex h-14 flex-col items-center justify-center gap-0.5 text-xs font-bold ${n.active ? "text-brand" : "text-[#6f687d]"}`}>
          <span className={`relative grid h-8 w-12 place-items-center rounded-full transition-colors ${n.active ? "bg-soft-2" : ""}`}>
            <Icon name={n.icon} size={23} />
            {n.href === "/merchant/cart" && count > 0 && <span className="absolute -top-1 left-0 grid h-[19px] min-w-[19px] place-items-center rounded-full bg-stone px-1 text-[11px] font-extrabold text-[#2b1e00]">{num(count)}</span>}
          </span>
          {n.label}
        </Link>
      ))}
    </nav>
  );
}

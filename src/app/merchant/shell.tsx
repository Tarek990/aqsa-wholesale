"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { BottomNav, type UnitKey } from "@/components/mobile";
import { PushSync } from "@/components/push-card";
import { api } from "@/lib/api-client";

export type Home = {
  name: string;
  phone: string;
  shopName: string | null;
  address: string | null;
  discountPct: number;
  balance: number;
  pending: number;
  creditLimit: number | null;
  openOrders: number;
  available: number | null;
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
};
const MerchantCtx = createContext<Ctx | null>(null);
export const useMerchant = () => {
  const c = useContext(MerchantCtx);
  if (!c) throw new Error("useMerchant outside MerchantShell");
  return c;
};

const ICONS = {
  products: "M3 9l9-6 9 6v11H3zM9 20v-6h6v6",
  cart: "M3 4h2l2.4 11h11L21 8H6.2M9 20h.01M18 20h.01",
  orders: "M8 4h11v16H5V7zM8 4v3H5M9 11h7M9 15h7",
  wallet: "M3 7h18v12H3zM3 7l3-3h12l3 3M16 13h2",
  account: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6",
};

export function MerchantShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [home, setHome] = useState<Home | null>(null);
  const [homeError, setHomeError] = useState<string | null>(null);
  const [wrongRole, setWrongRole] = useState(false);
  const [tick, setTick] = useState(0);
  const [cart, setCartState] = useState<Cart>(EMPTY);
  const [cartKey, setCartKey] = useState<string | null>(null);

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

  const value = useMemo(() => ({ home, homeError, reloadHome, wrongRole, cart, setCart, addToCart, clearCart }), [home, homeError, reloadHome, wrongRole, cart, setCart, addToCart, clearCart]);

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

  const count = cart.lines.length;
  const is = (p: string) => (p === "/merchant" ? path === "/merchant" : path.startsWith(p));
  return (
    <MerchantCtx.Provider value={value}>
      <PushSync />
      <div className="mx-auto min-h-screen max-w-xl bg-[#faf8fc] pb-24">{children}</div>
      <BottomNav
        tabs={[
          { href: "/merchant", label: "المنتجات", icon: ICONS.products, active: is("/merchant") },
          { href: "/merchant/cart", label: "السلة", icon: ICONS.cart, active: is("/merchant/cart"), badge: count },
          { href: "/merchant/orders", label: "أوردراتي", icon: ICONS.orders, active: is("/merchant/orders") },
          { href: "/merchant/wallet", label: "محفظتي", icon: ICONS.wallet, active: is("/merchant/wallet") || is("/merchant/pay") },
          { href: "/merchant/account", label: "حسابي", icon: ICONS.account, active: is("/merchant/account") },
        ]}
      />
    </MerchantCtx.Provider>
  );
}

// "محمد قدري · خصمك 33%"
export function useSub() {
  const { home } = useMerchant();
  if (!home) return "";
  return (
    <>
      {home.name} · <span className={home.discountPct > 0 ? "font-bold text-red-600" : ""}>خصمك {home.discountPct.toLocaleString("ar-EG-u-nu-latn")}%</span>
    </>
  );
}

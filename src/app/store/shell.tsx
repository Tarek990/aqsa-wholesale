"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { BottomNav } from "@/components/mobile";
import { PushSync } from "@/components/push-card";
import { api } from "@/lib/api-client";

type Me = { id: string; role: string; name: string; phone: string };
type Ctx = { me: Me | null; meError: string | null; unread: number; refresh: () => void };
const StoreCtx = createContext<Ctx | null>(null);
export const useStore = () => {
  const c = useContext(StoreCtx);
  if (!c) throw new Error("useStore outside StoreShell");
  return c;
};

export function StoreShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [me, setMe] = useState<Me | null>(null);
  const [meError, setMeError] = useState<string | null>(null);
  const [unread, setUnread] = useState(0);
  const [wrongRole, setWrongRole] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    api<Me>("GET", "/api/auth/me")
      .then((u) => {
        if (!alive) return;
        setMeError(null);
        if (u.role === "storekeeper") setMe(u);
        else setWrongRole(true);
      })
      .catch((e: Error) => alive && setMeError(e.message));
    api<{ unread: number }>("GET", "/api/notifications")
      .then((n) => alive && setUnread(n.unread))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [path, tick]);

  const refresh = useCallback(() => setTick((t) => t + 1), []);
  const value = useMemo(() => ({ me, meError, unread, refresh }), [me, meError, unread, refresh]);

  if (wrongRole)
    return (
      <div className="grid min-h-screen place-items-center p-6 text-center">
        <div className="flex flex-col items-center gap-3">
          <p className="font-bold">الحساب ده مش حساب أمين مخزن.</p>
          <a href="/api/auth/home" className="font-bold text-teal-2 underline">
            روح للصفحة بتاعة حسابك
          </a>
        </div>
      </div>
    );

  return (
    <StoreCtx.Provider value={value}>
      <PushSync />
      <div className="mx-auto min-h-screen max-w-xl bg-[#f6f7f7] pb-24">{children}</div>
      <BottomNav
        t="teal"
        tabs={[
          { href: "/store", label: "الأوردرات", icon: "M9 4h6v3H9zM6 6h12v15H6zM9 11h6M9 15h4", active: path === "/store" || path.startsWith("/store/orders") },
          { href: "/store/notifications", label: "الإشعارات", icon: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0", active: path.startsWith("/store/notifications"), badge: unread },
          { href: "/store/account", label: "حسابي", icon: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6", active: path.startsWith("/store/account") },
        ]}
      />
    </StoreCtx.Provider>
  );
}

export function useStoreSub() {
  const { me } = useStore();
  return me ? `أمين المخزن · ${me.name}` : "";
}

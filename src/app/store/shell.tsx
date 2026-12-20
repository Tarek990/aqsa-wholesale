"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "@/lib/api-client";

type Me = { id: string; role: string; name: string; phone: string };
type Ctx = { me: Me | null; unread: number; refresh: () => void };
const StoreCtx = createContext<Ctx | null>(null);
export const useStore = () => {
  const c = useContext(StoreCtx);
  if (!c) throw new Error("useStore outside StoreShell");
  return c;
};

export function StoreShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [me, setMe] = useState<Me | null>(null);
  const [unread, setUnread] = useState(0);
  const [wrongRole, setWrongRole] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    api<Me>("GET", "/api/auth/me")
      .then((u) => alive && (u.role === "storekeeper" ? setMe(u) : setWrongRole(true)))
      .catch(() => {});
    api<{ unread: number }>("GET", "/api/notifications")
      .then((n) => alive && setUnread(n.unread))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [path, tick]);

  const refresh = useCallback(() => setTick((t) => t + 1), []);
  const value = useMemo(() => ({ me, unread, refresh }), [me, unread, refresh]);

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
      <div className="mx-auto min-h-screen max-w-xl bg-[#f6f7f7] pb-10">{children}</div>
    </StoreCtx.Provider>
  );
}

export function useStoreSub() {
  const { me } = useStore();
  return me ? `أمين المخزن · ${me.name}` : "";
}

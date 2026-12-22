"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Logo } from "@/components/brand";
import { Icon, type IconName } from "@/components/icons";
import { LogoutButton } from "@/components/logout-button";
import { PushSync } from "@/components/push-card";
import { api } from "@/lib/api-client";

type Me = { id: string; role: string; name: string; phone: string };
type Waiting = { newOrders: number; pendingPayments: number };

const AdminCtx = createContext<{ me: Me | null; refresh: () => void }>({ me: null, refresh: () => {} });
export const useAdmin = () => useContext(AdminCtx);

const NAV: { href: string; label: string; icon: IconName }[] = [
  { href: "/admin", label: "الرئيسية", icon: "home" },
  { href: "/admin/orders", label: "الأوردرات", icon: "orders" },
  { href: "/admin/payments", label: "المدفوعات", icon: "payments" },
  { href: "/admin/merchants", label: "التجار", icon: "merchants" },
  { href: "/admin/products", label: "المنتجات", icon: "products" },
  { href: "/admin/reports", label: "التقارير", icon: "chart" },
  { href: "/admin/staff", label: "أمناء المخزن", icon: "staff" },
  { href: "/admin/notifications", label: "الإشعارات", icon: "bell" },
  { href: "/admin/settings", label: "الإعدادات", icon: "settings" },
];

export function AdminShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [me, setMe] = useState<Me | null>(null);
  const [denied, setDenied] = useState(false);
  const [menu, setMenu] = useState(false); // phone only: the side menu is a drawer

  useEffect(() => {
    if (!menu) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    window.addEventListener("keydown", h);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", h);
      document.body.style.overflow = "";
    };
  }, [menu]);

  useEffect(() => {
    api<Me>("GET", "/api/auth/me")
      .then((u) => (u.role === "admin" ? setMe(u) : setDenied(true)))
      .catch(() => {});
  }, []);

  // What is waiting for the admin: checked on every page change and once a minute.
  const [unread, setUnread] = useState(0);
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  const refresh = useCallback(() => {
    api<{ unread: number }>("GET", "/api/notifications")
      .then((n) => setUnread(n.unread))
      .catch(() => {});
    api<Waiting>("GET", "/api/admin/overview")
      .then(setWaiting)
      .catch(() => {});
  }, []);
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 60000);
    return () => clearInterval(t);
  }, [refresh, path]);
  const ctx = useMemo(() => ({ me, refresh }), [me, refresh]);

  if (denied)
    return (
      <div className="grid min-h-screen place-items-center p-6 text-center">
        <div className="flex flex-col items-center gap-3">
          <p className="font-bold">الحساب ده مش حساب أدمن.</p>
          <p className="text-sm text-muted">سجّل خروج وادخل بحساب الأدمن.</p>
          <LogoutButton className="h-11 px-5 text-sm" />
        </div>
      </div>
    );

  const isActive = (href: string) => (href === "/admin" ? path === "/admin" : path.startsWith(href));
  const badge: Record<string, number> = {
    "/admin/orders": waiting?.newOrders ?? 0,
    "/admin/payments": waiting?.pendingPayments ?? 0,
    "/admin/notifications": unread,
  };

  return (
    <div className="min-h-screen lg:flex">
      <PushSync />
      <header className="sticky top-0 z-30 flex items-center gap-3 bg-night px-4 py-2.5 text-white lg:hidden">
        <button onClick={() => setMenu(true)} aria-label="افتح القايمة" aria-expanded={menu} className="grid size-11 place-items-center rounded-xl bg-white/10">
          <Icon name="menu" size={22} />
        </button>
        <Logo size={40} />
        <strong className="flex-1 font-display text-2xl">الأقصى</strong>
        <Link href="/admin/notifications" aria-label={unread ? `الإشعارات، ${unread} جديد` : "الإشعارات"} className="relative grid size-11 place-items-center rounded-xl bg-white/10">
          <Icon name="bell" size={22} />
          {unread > 0 && <span className="absolute top-2 left-2 size-2.5 rounded-full bg-stone ring-2 ring-night" />}
        </Link>
      </header>
      {menu && <div className="fixed inset-0 z-40 bg-night/60 lg:hidden" onClick={() => setMenu(false)} />}
      <aside
        className={`fixed inset-y-0 right-0 z-50 w-68 flex-col overflow-y-auto bg-night py-5 text-white lg:sticky lg:top-0 lg:z-auto lg:flex lg:h-screen lg:w-62 lg:shrink-0 ${menu ? "flex" : "hidden"}`}
      >
        <div className="mb-7 flex items-center gap-3 px-5">
          <Logo size={52} />
          <div>
            <div className="font-display text-2xl leading-tight">الأقصى</div>
            <div className="text-[13px] text-white/70">لوحة تحكم الجملة</div>
          </div>
          <button onClick={() => setMenu(false)} aria-label="اقفل القايمة" className="ms-auto grid size-11 place-items-center rounded-xl bg-white/10 lg:hidden">
            <Icon name="close" />
          </button>
        </div>
        {/* The open page is a folder tab that joins the page itself. */}
        <nav className="flex flex-col gap-0.5 ps-3">
          {NAV.map((n) => {
            const active = isActive(n.href);
            const count = badge[n.href] ?? 0;
            return (
              <Link
                key={n.href}
                href={n.href}
                onClick={() => setMenu(false)}
                aria-current={active ? "page" : undefined}
                className={`flex h-12 items-center gap-3 rounded-s-2xl px-3.5 text-[15px] font-bold transition-colors ${active ? "folder-tab bg-paper text-brand" : "text-white/80 hover:bg-white/10 hover:text-white"}`}
              >
                <Icon name={n.icon} size={21} />
                {n.label}
                {count > 0 && (
                  <span dir="ltr" className="ms-auto grid h-6 min-w-6 place-items-center rounded-full bg-stone px-1.5 text-xs font-extrabold text-[#2b1e00]">
                    {count > 99 ? "99+" : count}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto px-4 pt-6">
          <div className="mb-3 px-1">
            <div className="font-bold">{me?.name ?? "…"}</div>
            <div className="text-right text-[13px] text-white/70" dir="ltr">
              {me?.phone}
            </div>
          </div>
          <LogoutButton className="h-11 text-[15px]" />
        </div>
      </aside>
      <main className="mx-auto w-full max-w-[1400px] min-w-0 flex-1 p-4 sm:p-6 lg:px-9 lg:py-8">
        <AdminCtx.Provider value={ctx}>{children}</AdminCtx.Provider>
      </main>
    </div>
  );
}

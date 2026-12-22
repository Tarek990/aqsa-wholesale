"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { LogoutButton } from "@/components/logout-button";
import { api } from "@/lib/api-client";

type Me = { id: string; role: string; name: string; phone: string };

const AdminCtx = createContext<{ refresh: () => void }>({ refresh: () => {} });
export const useAdmin = () => useContext(AdminCtx);

const NAV = [
  { href: "/admin", label: "الرئيسية", icon: "⌂" },
  { href: "/admin/notifications", label: "الإشعارات", icon: "◔" },
  { href: "/admin/orders", label: "الأوردرات", icon: "▤" },
  { href: "/admin/payments", label: "المدفوعات", icon: "◫" },
  { href: "/admin/merchants", label: "التجار", icon: "◉" },
  { href: "/admin/products", label: "المنتجات", icon: "◈" },
  { href: "/admin/staff", label: "أمناء المخزن", icon: "▦" },
  { href: "/admin/settings", label: "الإعدادات", icon: "⚙" },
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

  // Unread notifications: checked on every page change and once a minute.
  const [unread, setUnread] = useState(0);
  const refresh = useCallback(() => {
    api<{ unread: number }>("GET", "/api/notifications")
      .then((n) => setUnread(n.unread))
      .catch(() => {});
  }, []);
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 60000);
    return () => clearInterval(t);
  }, [refresh, path]);
  const ctx = useMemo(() => ({ refresh }), [refresh]);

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

  return (
    <div className="min-h-screen lg:flex">
      <header className="sticky top-0 z-30 flex items-center gap-3 bg-[#2a1240] px-4 py-2.5 text-white lg:hidden">
        <button onClick={() => setMenu(true)} aria-label="افتح القايمة" aria-expanded={menu} className="grid size-11 place-items-center rounded-xl bg-white/10">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
        <strong className="text-base">{NAV.find((n) => (n.href === "/admin" ? path === "/admin" : path.startsWith(n.href)))?.label}</strong>
      </header>
      {menu && <div className="fixed inset-0 z-40 bg-ink/50 lg:hidden" onClick={() => setMenu(false)} />}
      <aside
        className={`fixed inset-y-0 right-0 z-50 w-64 flex-col overflow-y-auto bg-[#2a1240] p-4 text-white lg:sticky lg:top-0 lg:z-auto lg:flex lg:h-screen lg:w-60 lg:shrink-0 ${menu ? "flex" : "hidden"}`}
      >
        <div className="mb-6 flex items-center gap-3 px-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.jpg" alt="" className="size-10 rounded-xl" />
          <div>
            <div className="font-extrabold">الأقصى</div>
            <div className="text-xs text-white/60">لوحة تحكم الجملة</div>
          </div>
          <button onClick={() => setMenu(false)} aria-label="اقفل القايمة" className="ms-auto grid size-11 place-items-center rounded-xl bg-white/10 text-lg lg:hidden">
            ✕
          </button>
        </div>
        <nav className="flex flex-col gap-1">
          {NAV.map((n) => {
            const active = n.href === "/admin" ? path === "/admin" : path.startsWith(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                onClick={() => setMenu(false)}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold transition ${
                  active ? "bg-brand-2 text-white" : "text-white/75 hover:bg-white/10"
                }`}
              >
                <span className="w-4 text-center opacity-80">{n.icon}</span>
                {n.label}
                {n.href === "/admin/notifications" && unread > 0 && (
                  <span dir="ltr" className="ms-auto grid h-5 min-w-5 place-items-center rounded-full bg-[#d9a520] px-1.5 text-[11px] font-extrabold text-[#2b1e00]">{unread > 99 ? "99+" : unread}</span>
                )}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto rounded-xl bg-white/10 p-3 text-xs">
          <div className="font-bold">{me?.name ?? "…"}</div>
          <div className="mt-0.5 text-white/60" dir="ltr">
            {me?.phone}
          </div>
          <LogoutButton className="mt-3 h-10 text-sm" />
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
        <AdminCtx.Provider value={ctx}>{children}</AdminCtx.Provider>
      </main>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ApiClientError, uploadImage } from "@/lib/api-client";
import { compressImage } from "@/lib/image";
import { Logo } from "./brand";

export type Theme = "brand" | "teal";
const T = {
  brand: { solid: "bg-brand-2 text-white", soft: "bg-soft-2 text-brand", text: "text-brand", border: "border-brand-2", ring: "border-line" },
  teal: { solid: "bg-teal text-white", soft: "bg-teal-bg text-teal-2", text: "text-teal-2", border: "border-teal", ring: "border-teal-line" },
} as const;
export const theme = (t: Theme) => T[t];

/* ───── Header ───── */

export function MobileHeader({
  title,
  sub,
  back,
  right,
  t = "brand",
}: {
  title: string;
  sub?: ReactNode;
  back?: boolean | string;
  right?: ReactNode;
  t?: Theme;
}) {
  const router = useRouter();
  return (
    <header className="no-print sticky top-0 z-20 flex items-center gap-2.5 border-b border-soft-2 bg-white px-4 py-3">
      {back ? (
        <button
          onClick={() => (typeof back === "string" ? router.push(back) : router.back())}
          aria-label="رجوع"
          className={`grid size-10 shrink-0 place-items-center rounded-xl ${theme(t).soft}`}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </button>
      ) : (
        <Logo size={44} />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <strong className="truncate text-lg leading-tight font-extrabold">{title}</strong>
        {sub && <span className="truncate text-xs text-muted">{sub}</span>}
      </div>
      {right}
    </header>
  );
}

export function BellLink({ href, unread, t = "brand" }: { href: string; unread: number; t?: Theme }) {
  return (
    <Link href={href} aria-label={unread ? `الإشعارات، ${unread} جديد` : "الإشعارات"} className={`relative grid size-10 shrink-0 place-items-center rounded-xl ${theme(t).soft}`}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      </svg>
      {unread > 0 && (
        <span className="absolute -top-1 -left-1 grid h-5 min-w-5 place-items-center rounded-full bg-[#d9a520] px-1 text-[11px] font-extrabold text-[#2b1e00]">
          {unread > 99 ? "99+" : unread.toLocaleString("ar-EG-u-nu-latn")}
        </span>
      )}
    </Link>
  );
}

/* ───── Bottom navigation ───── */

export type Tab = { href: string; label: string; icon: string; active: boolean; badge?: number };

export function BottomNav({ tabs, t = "brand" }: { tabs: Tab[]; t?: Theme }) {
  return (
    <nav className="no-print pb-safe fixed inset-x-0 bottom-0 z-20 mx-auto grid max-w-xl border-t border-soft-2 bg-white px-2 pt-1.5" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.active ? "page" : undefined}
          className={`relative flex h-14 flex-col items-center justify-center gap-0.5 text-xs font-bold ${tab.active ? theme(t).text : "text-[#6f687d]"}`}
        >
          <span className={`grid h-8 w-14 place-items-center rounded-full transition-colors ${tab.active ? theme(t).soft : ""}`}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={tab.icon} />
          </svg>
          </span>
          {tab.label}
          {!!tab.badge && (
            <span className="absolute top-0.5 right-1/2 -mr-6 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#d9a520] px-1 text-[11px] text-[#2b1e00]">
              {tab.badge.toLocaleString("ar-EG-u-nu-latn")}
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}

/* ───── Building blocks ───── */

export function MBtn({
  t = "brand",
  kind = "solid",
  className = "",
  ...p
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { t?: Theme; kind?: "solid" | "outline" | "danger" }) {
  const k =
    kind === "solid"
      ? theme(t).solid
      : kind === "danger"
        ? "border border-[#d9b8b8] bg-white text-bad"
        : `border ${theme(t).ring} bg-white ${theme(t).text}`;
  return <button {...p} className={`h-[52px] w-full rounded-2xl text-base font-bold transition active:scale-[.99] ${k} ${className}`} />;
}

export function Box({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-soft-2 bg-white ${className}`}>{children}</div>;
}

export function Note({ tone = "warn", children }: { tone?: "warn" | "brand" | "teal" | "bad" | "ok"; children: ReactNode }) {
  const c = {
    warn: "bg-[#fff6dc] text-[#5c4300]",
    brand: "bg-soft-2 text-brand",
    teal: "bg-teal-bg text-teal-2",
    bad: "bg-bad-bg text-bad",
    ok: "bg-ok-bg text-ok",
  }[tone];
  return <div className={`rounded-2xl px-3.5 py-3 text-[13px] leading-relaxed ${c}`}>{children}</div>;
}

// A message from the company about this order. Kept apart from everything else so it can't be missed.
export function AdminMessage({ title, date, reason }: { title: string; date?: string; reason: string | null }) {
  return (
    <section aria-label="رسالة من الإدارة" className="overflow-hidden rounded-2xl border-2 border-[#d9a520] bg-white">
      <div className="flex items-center gap-2 bg-[#ffedb8] px-3.5 py-2.5 text-[#4d3700]">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0" aria-hidden="true">
          <path d="M4 10v4h3l7 4V6l-7 4zM18 9.5a4 4 0 0 1 0 5" />
        </svg>
        <strong className="text-[15px]">رسالة من الإدارة</strong>
        {date && <span className="ms-auto text-[13px]">{date}</span>}
      </div>
      <div className="flex flex-col gap-1.5 px-3.5 py-3">
        <span className="text-sm text-muted">{title}</span>
        {reason && (
          <>
            <span className="mt-1 text-[13px] font-bold text-muted">السبب</span>
            <p className="text-lg leading-relaxed font-extrabold break-words text-ink">{reason}</p>
          </>
        )}
      </div>
    </section>
  );
}

export function Stepper({
  value,
  onChange,
  min = 0,
  max,
  t = "brand",
  suffix,
}: {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  t?: Theme;
  suffix?: string;
}) {
  // While typing we show the raw text; otherwise the real value.
  const [text, setText] = useState<string | null>(null);
  const clamp = (n: number) => Math.max(min, max == null ? n : Math.min(max, n));
  return (
    <div className="flex items-center gap-2.5">
      <button type="button" onClick={() => onChange(clamp(value + 1))} disabled={max != null && value >= max} aria-label="زوّد" className={`grid size-10 place-items-center rounded-xl text-xl font-bold ${theme(t).solid}`}>
        +
      </button>
      <input
          inputMode="numeric"
          aria-label="الكمية"
          value={text ?? String(value)}
          onChange={(e) => {
            const v = e.target.value.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "");
            setText(v);
            if (v !== "") onChange(clamp(Number(v)));
          }}
          onBlur={() => setText(null)}
          className="w-12 rounded-lg bg-transparent text-center text-lg font-extrabold outline-none focus:bg-soft"
        />
      <button type="button" onClick={() => onChange(clamp(value - 1))} disabled={value <= min} aria-label="قلّل" className={`grid size-10 place-items-center rounded-xl text-xl font-bold ${theme(t).soft}`}>
        −
      </button>
      {suffix && <span className="text-sm font-bold text-muted">{suffix}</span>}
    </div>
  );
}

// Bottom sheet for mobile. `wide` turns it into a centred dialog on computers;
// its content ends with its own bar, so the sheet adds no space under it.
export function Sheet({ open, onClose, title, wide, children }: { open: boolean; onClose: () => void; title: string; wide?: boolean; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", h);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className={`fixed inset-0 z-40 flex items-end justify-center bg-night/55 ${wide ? "lg:items-center lg:p-6" : ""}`} onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()} className={`sheet-in max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-white px-4 pt-3 ${wide ? "lg:max-w-4xl lg:rounded-3xl lg:px-6" : "pb-safe"}`}>
        <div className={`mx-auto mb-3 h-1.5 w-12 rounded-full bg-line ${wide ? "lg:hidden" : ""}`} />
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xl font-extrabold">{title}</h2>
          <button onClick={onClose} aria-label="قفل" className="grid size-11 shrink-0 place-items-center rounded-xl bg-soft text-ink hover:bg-soft-2">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// Photo picker: compresses, uploads, and reports the uploaded image id.
export function PhotoPicker({
  label,
  hint,
  t = "brand",
  capture,
  onUploaded,
}: {
  label: string;
  hint?: string;
  t?: Theme;
  capture?: boolean;
  onUploaded: (img: { id: string; url: string; preview: string }) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  async function pick(file?: File) {
    if (!file) return;
    setBusy(true);
    setErr(null);
    try {
      const blob = await compressImage(file);
      const res = await uploadImage(blob);
      onUploaded({ ...res, preview: URL.createObjectURL(blob) });
    } catch (e) {
      setErr(e instanceof ApiClientError || e instanceof Error ? e.message : "الصورة ما اترفعتش.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }
  return (
    <div className="flex flex-col gap-2">
      <label className={`relative flex cursor-pointer flex-col items-center gap-2.5 rounded-3xl border-2 border-dashed ${t === "teal" ? "border-[#a9c7c3]" : "border-[#c9bcd9]"} bg-white px-4 py-6 text-center`}>
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={theme(t).text} aria-hidden="true">
          <path d="M4 7h3l2-3h6l2 3h3v12H4z" />
          <circle cx="12" cy="13" r="4" />
        </svg>
        <strong className={`text-base ${theme(t).text}`}>{busy ? "بنرفع الصورة…" : label}</strong>
        {hint && <span className="text-[13px] text-muted">{hint}</span>}
        <span className={`h-11 rounded-xl px-5 text-[15px] leading-[44px] font-bold ${theme(t).solid}`}>{capture ? "افتح الكاميرا" : "اختار صورة"}</span>
        <input
          ref={input}
          type="file"
          accept="image/*"
          {...(capture ? { capture: "environment" as const } : {})}
          disabled={busy}
          aria-label={label}
          onChange={(e) => pick(e.target.files?.[0])}
          className="absolute size-px overflow-hidden opacity-0"
        />
      </label>
      {err && <Note tone="bad">{err}</Note>}
    </div>
  );
}

export function Center({ children }: { children: ReactNode }) {
  return <div className="px-6 py-16 text-center text-[15px] text-muted">{children}</div>;
}

export const UNIT_AR = { piece: "قطعة", pack: "باكو", carton: "كرتونة" } as const;
export type UnitKey = keyof typeof UNIT_AR;
export const qtyAr = (n: number, u: UnitKey) => `${n.toLocaleString("ar-EG-u-nu-latn")} ${UNIT_AR[u]}`;

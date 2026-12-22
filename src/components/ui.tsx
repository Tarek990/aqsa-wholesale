"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "./icons";
import { RowsSkeleton } from "./states";

type BtnKind = "primary" | "ghost" | "danger" | "soft";
const btn: Record<BtnKind, string> = {
  primary: "bg-brand text-white hover:bg-brand-2",
  ghost: "bg-white text-brand border border-line hover:bg-soft",
  danger: "bg-bad text-white hover:opacity-90",
  soft: "bg-soft-2 text-brand hover:bg-line",
};

export function Button({
  kind = "primary",
  size = "md",
  className = "",
  ...p
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  kind?: BtnKind;
  size?: "sm" | "md";
}) {
  const s =
    size === "sm"
      ? "h-9 px-3.5 text-[13px] rounded-lg"
      : "h-11 px-5 text-[15px] rounded-xl";
  return (
    <button
      {...p}
      className={`${btn[kind]} ${s} inline-flex items-center justify-center gap-1.5 font-bold whitespace-nowrap transition ${className}`}
    />
  );
}

export function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[13px] font-bold text-ink">{label}</span>
      {children}
      {hint && !error && (
        <span className="text-xs text-muted leading-relaxed">{hint}</span>
      )}
      {error && <span className="text-xs font-bold text-bad">{error}</span>}
    </label>
  );
}

export const inputCls =
  "h-11 w-full rounded-xl border border-[#cfc5dc] bg-white px-3 text-[15px] outline-none hover:border-[#b3a5c6] focus:border-brand-2 focus:ring-3 focus:ring-brand-2/20";

export function Input(p: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={`${inputCls} ${p.className ?? ""}`} />;
}

// Keeps digits only (Arabic digits become 0-9), with up to `decimals` digits after the point.
function cleanNumber(text: string, decimals: number) {
  const t = text
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/٫/g, ".")
    .replace(/[^\d.]/g, "");
  const [int, ...rest] = t.split(".");
  const whole = int.replace(/^0+(?=\d)/, "");
  if (!decimals || !rest.length) return whole;
  return `${whole || "0"}.${rest.join("").slice(0, decimals)}`;
}

const groupDigits = (v: string) => {
  const [int, dec] = v.split(".");
  return int.replace(/\B(?=(\d{3})+$)/g, ",") + (dec === undefined ? "" : `.${dec}`);
};

// Number field: accepts digits only, no arrows, and shows big numbers as 1,500,000.
// `value` and `onValue` use the plain number as text ("1500000").
export function NumberInput({
  value,
  onValue,
  decimals = 0,
  className = "",
  ...p
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange"> & { value: string; onValue: (v: string) => void; decimals?: number }) {
  const ref = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null); // digits (and point) before the cursor
  const shown = groupDigits(value);

  // The commas move while typing, so put the cursor back after the same digit.
  useLayoutEffect(() => {
    if (caret.current == null || !ref.current) return;
    let i = 0;
    for (let left = caret.current; i < shown.length && left > 0; i++) if (shown[i] !== ",") left--;
    ref.current.setSelectionRange(i, i);
    caret.current = null;
  });

  return (
    <input
      {...p}
      ref={ref}
      type="text"
      inputMode={decimals ? "decimal" : "numeric"}
      autoComplete="off"
      dir={value ? "ltr" : undefined}
      value={shown}
      onChange={(e) => {
        const next = cleanNumber(e.target.value, decimals);
        const before = cleanNumber(e.target.value.slice(0, e.target.selectionStart ?? undefined), decimals);
        caret.current = Math.min(before.length, next.length);
        onValue(next);
      }}
      className={`${inputCls} text-right ${className}`}
    />
  );
}

// Password field with an eye button to show or hide what was typed.
export function PasswordInput({
  className = "",
  ...p
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? "اخفي الباسورد" : "اعرض الباسورد"}
        aria-pressed={show}
        className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted hover:text-ink"
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
          {show && <path d="M3 3l18 18" />}
        </svg>
      </button>
      <input
        {...p}
        type={show ? "text" : "password"}
        dir="ltr"
        className={`${inputCls} text-left ${className}`}
      />
    </div>
  );
}

export function SearchInput({ className = "", ...p }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className={`relative w-full sm:max-w-xs ${className}`}>
      <Icon name="search" size={19} className="pointer-events-none absolute top-3 right-3 text-muted" />
      <input {...p} type="search" aria-label={p.placeholder} className={`${inputCls} pr-10`} />
    </div>
  );
}

// Filters where every choice is visible and one tap away.
export function Tabs<K extends string>({ value, onChange, options, label }: { value: K; onChange: (k: K) => void; options: [K, string][]; label: string }) {
  return (
    <div role="group" aria-label={label} className="no-scrollbar flex max-w-full gap-1 overflow-x-auto rounded-xl bg-[#e7e1ef] p-1">
      {options.map(([k, text]) => (
        <button key={k} type="button" onClick={() => onChange(k)} aria-pressed={value === k} className={`h-9 shrink-0 rounded-lg px-3.5 text-sm font-bold transition-colors ${value === k ? "bg-white text-brand shadow-sm" : "text-muted hover:text-ink"}`}>
          {text}
        </button>
      ))}
    </div>
  );
}

export type MenuItem = { label: string; icon: IconName; danger?: boolean; onClick: () => void };

// The less common actions of a row, behind one button.
export function RowMenu({ label, items, disabled }: { label: string; items: MenuItem[]; disabled?: boolean }) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const W = 190;

  useEffect(() => {
    if (!pos) return;
    box.current?.querySelector("button")?.focus();
    const close = () => setPos(null);
    const down = (e: PointerEvent) => !box.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node) && close();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        btn.current?.focus();
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const all = [...(box.current?.querySelectorAll("button") ?? [])];
      const i = all.indexOf(document.activeElement as HTMLButtonElement);
      all[(i + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length]?.focus();
    };
    window.addEventListener("pointerdown", down);
    window.addEventListener("keydown", key);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("keydown", key);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [pos]);

  function toggle() {
    if (pos) return setPos(null);
    const r = btn.current!.getBoundingClientRect();
    const h = items.length * 44 + 12;
    setPos({ top: r.bottom + 6 + h > window.innerHeight ? r.top - h - 6 : r.bottom + 6, left: Math.max(8, Math.min(r.left, window.innerWidth - W - 8)) });
  }

  return (
    <>
      <button ref={btn} type="button" onClick={toggle} disabled={disabled} aria-label={label} aria-haspopup="menu" aria-expanded={!!pos} className="grid size-9 shrink-0 place-items-center rounded-lg border border-line bg-white text-ink hover:bg-soft">
        <Icon name="dots" />
      </button>
      {pos && (
        <div ref={box} role="menu" aria-label={label} style={{ top: pos.top, left: pos.left, width: W }} className="fixed z-40 rounded-xl border border-line bg-white p-1.5 text-right shadow-xl">
          {items.map((i) => (
            <button
              key={i.label}
              type="button"
              role="menuitem"
              onClick={() => {
                setPos(null);
                i.onClick();
              }}
              className={`flex h-11 w-full items-center gap-2.5 rounded-lg px-3 text-sm font-bold ${i.danger ? "text-red-700 hover:bg-red-50" : "text-ink hover:bg-soft"}`}
            >
              <Icon name={i.icon} size={18} />
              {i.label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

export function Select(p: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={`${inputCls} ${p.className ?? ""}`} />;
}

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-2xl border border-line bg-white ${className}`}>
      {children}
    </section>
  );
}

export function Chip({
  tone,
  children,
}: {
  tone: "ok" | "bad" | "warn" | "brand" | "muted" | "discount";
  children: ReactNode;
}) {
  const t = {
    ok: "bg-ok-bg text-ok",
    bad: "bg-bad-bg text-bad",
    warn: "bg-warn-bg text-warn",
    brand: "bg-soft-2 text-brand",
    muted: "bg-soft text-muted",
    discount: "bg-red-50 text-red-600",
  }[tone];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap ${t}`}
    >
      {children}
    </span>
  );
}

export function PageHead({
  title,
  sub,
  action,
}: {
  title: string;
  sub?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-[28px] leading-tight font-extrabold text-ink sm:text-[34px]">{title}</h1>
        {sub && <p className="mt-1.5 max-w-[65ch] text-[15px] text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  wide,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-night/55 p-3 pt-[4vh] sm:p-4 sm:pt-[6vh]"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`w-full ${wide ? "max-w-3xl" : "max-w-lg"} dialog-in rounded-3xl bg-white shadow-2xl`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-soft-2 px-5 py-4 sm:px-6">
          <h2 className="text-xl font-extrabold text-ink">{title}</h2>
          <button
            onClick={onClose}
            aria-label="قفل"
            className="grid size-11 place-items-center rounded-xl bg-soft text-ink hover:bg-soft-2"
          >
            <Icon name="close" />
          </button>
        </div>
        <div className="p-5 sm:p-6">{children}</div>
      </div>
    </div>
  );
}

export function Alert({
  tone = "bad",
  children,
}: {
  tone?: "bad" | "ok" | "warn";
  children: ReactNode;
}) {
  const t = {
    bad: "bg-bad-bg text-bad",
    ok: "bg-ok-bg text-ok",
    warn: "bg-warn-bg text-warn",
  }[tone];
  return (
    <div
      className={`rounded-xl px-4 py-3 text-sm font-bold leading-relaxed ${t}`}
    >
      {children}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-14 text-center text-[15px] text-muted">
      <span className="block h-14 w-10 rounded-t-full border-2 border-dashed border-[#c9bcd9]" aria-hidden="true" />
      <p>{children}</p>
    </div>
  );
}

export function Loading() {
  return <RowsSkeleton />;
}

// Confirm dialog for destructive actions.
export function Confirm({
  open,
  title,
  body,
  confirmText,
  danger = true,
  busy,
  error,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  body: ReactNode;
  confirmText: string;
  danger?: boolean;
  busy?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} title={title} onClose={onCancel}>
      <div className="flex flex-col gap-4">
        <div className="text-sm leading-7 text-ink">{body}</div>
        {error && <Alert>{error}</Alert>}
        <div className="flex gap-2">
          <Button
            kind={danger ? "danger" : "primary"}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? "لحظة…" : confirmText}
          </Button>
          <Button kind="ghost" onClick={onCancel} disabled={busy}>
            رجوع
          </Button>
        </div>
      </div>
    </Modal>
  );
}

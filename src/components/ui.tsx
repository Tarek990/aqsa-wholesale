"use client";

import { useEffect, useState, type ReactNode } from "react";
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
      ? "h-8 px-3 text-[13px] rounded-lg"
      : "h-10 px-4 text-sm rounded-xl";
  return (
    <button
      {...p}
      className={`${btn[kind]} ${s} font-bold whitespace-nowrap transition ${className}`}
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
  "h-10 w-full rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-brand-2 focus:ring-2 focus:ring-brand-2/15";

export function Input(p: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={`${inputCls} ${p.className ?? ""}`} />;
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
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-extrabold text-ink">{title}</h1>
        {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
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
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/40 p-4 pt-[6vh]"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`w-full ${wide ? "max-w-3xl" : "max-w-lg"} rounded-2xl bg-white shadow-xl`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-soft-2 px-5 py-4">
          <h2 className="text-lg font-extrabold text-ink">{title}</h2>
          <button
            onClick={onClose}
            aria-label="قفل"
            className="grid size-8 place-items-center rounded-lg text-muted hover:bg-soft"
          >
            ✕
          </button>
        </div>
        <div className="p-5">{children}</div>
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
    <div className="px-6 py-14 text-center text-sm text-muted">{children}</div>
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

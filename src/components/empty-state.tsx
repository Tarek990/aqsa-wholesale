import Link from "next/link";
import type { ReactNode } from "react";

// Big drawings for pages with nothing in them yet. Each object stands in an arch, like the logo.
const ART = {
  cart: (
    <>
      <path d="M58 72h20l8 22" fill="none" stroke="#2a1240" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M82 88h108l-15 56H97z" fill="#5e2b8c" />
      <path d="M82 88h108l-4 14H86z" fill="#7a42ad" />
      <path d="M112 104l6 38M136 104v38M160 104l-6 38M90 122h90" stroke="#e9e1f3" strokeWidth="4" strokeLinecap="round" />
      <path d="M99 144l-6 16h84" fill="none" stroke="#2a1240" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="104" cy="177" r="11" fill="#2a1240" />
      <circle cx="166" cy="177" r="11" fill="#2a1240" />
      <circle cx="104" cy="177" r="4" fill="#e3b341" />
      <circle cx="166" cy="177" r="4" fill="#e3b341" />
    </>
  ),
  orders: (
    <>
      <rect x="98" y="52" width="64" height="80" rx="6" fill="#fff" stroke="#dcd5e6" strokeWidth="3" />
      <path d="M110 70h40M110 84h40M110 98h24" stroke="#23a596" strokeWidth="5" strokeLinecap="round" />
      <path d="M72 116h116v66a6 6 0 0 1-6 6H78a6 6 0 0 1-6-6z" fill="#d8b25a" />
      <path d="M72 116h116v13H72z" fill="#b98d38" />
      <path d="M72 116l-24 20 20 12 14-32zM188 116l24 20-20 12-14-32z" fill="#f0d794" />
      <rect x="112" y="150" width="36" height="20" rx="4" fill="#5e2b8c" />
    </>
  ),
  wallet: (
    <>
      <circle cx="152" cy="78" r="26" fill="#e3b341" />
      <circle cx="152" cy="78" r="17" fill="none" stroke="#b98d38" strokeWidth="4" />
      <path d="M66 98a12 12 0 0 1 12-12h92a12 12 0 0 1 12 12v12H66z" fill="#2a1240" />
      <rect x="66" y="100" width="128" height="84" rx="12" fill="#5e2b8c" />
      <path d="M76 112h108" stroke="#9b6cc6" strokeWidth="3" strokeDasharray="7 6" strokeLinecap="round" />
      <path d="M154 126h46a6 6 0 0 1 6 6v22a6 6 0 0 1-6 6h-46a17 17 0 0 1 0-34z" fill="#23a596" />
      <circle cx="158" cy="143" r="6" fill="#fff" />
    </>
  ),
  bell: (
    <>
      <path d="M118 168a12 12 0 0 0 24 0z" fill="#0f6b63" />
      <circle cx="130" cy="62" r="9" fill="#b98d38" />
      <path d="M130 66c-30 0-42 22-42 48 0 28-14 38-14 50h112c0-12-14-22-14-50 0-26-12-48-42-48z" fill="#e3b341" />
      <path d="M130 66c-30 0-42 22-42 48 0 28-14 38-14 50h30c-4-60 2-90 26-98z" fill="#f0d794" />
      <rect x="66" y="158" width="128" height="12" rx="6" fill="#5e2b8c" />
    </>
  ),
  search: (
    <>
      <rect x="76" y="66" width="84" height="112" rx="8" fill="#23a596" />
      <path d="M76 74a8 8 0 0 1 8-8h10v112H84a8 8 0 0 1-8-8z" fill="#0f6b63" />
      <path d="M108 90h36M108 104h24" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      <path d="M172 158l24 26" stroke="#2a1240" strokeWidth="14" strokeLinecap="round" />
      <circle cx="152" cy="134" r="32" fill="#fff" fillOpacity=".88" stroke="#5e2b8c" strokeWidth="10" />
    </>
  ),
  paid: (
    <>
      <path d="M86 56h88v128l-15-10-14 10-15-10-15 10-14-10-15 10z" fill="#fff" stroke="#dcd5e6" strokeWidth="3" strokeLinejoin="round" />
      <path d="M102 78h56M102 94h56M102 110h30" stroke="#c9bcd9" strokeWidth="5" strokeLinecap="round" />
      <circle cx="166" cy="146" r="28" fill="#0f6b63" />
      <path d="M153 146l9 10 18-19" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
} as const;

const BTN = "mt-4 grid h-[52px] min-w-52 place-items-center rounded-2xl bg-brand-2 px-8 text-base font-bold text-white";

export function EmptyState({ art, title, children, action }: { art: keyof typeof ART; title: string; children?: ReactNode; action?: { label: string; href?: string; onClick?: () => void } }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-2 px-4 py-8 text-center">
      <svg viewBox="0 0 260 210" className="mb-3 w-64 max-w-full sm:w-80" aria-hidden="true">
        <path d="M42 190v-86a88 88 0 0 1 176 0v86z" fill="#e6dcf2" />
        <path d="M54 190v-86a76 76 0 0 1 152 0v86z" fill="#f1ebf8" />
        <path d="M14 192h232" stroke="#d8c9e6" strokeWidth="6" strokeLinecap="round" />
        {ART[art]}
      </svg>
      <h2 className="text-xl font-extrabold">{title}</h2>
      {children && <p className="max-w-sm text-[15px] leading-relaxed text-muted">{children}</p>}
      {action?.href && (
        <Link href={action.href} className={BTN}>
          {action.label}
        </Link>
      )}
      {action?.onClick && (
        <button type="button" onClick={action.onClick} className={BTN}>
          {action.label}
        </button>
      )}
    </div>
  );
}

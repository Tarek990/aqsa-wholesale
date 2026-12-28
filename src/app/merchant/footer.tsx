"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand";
import { Icon } from "@/components/icons";
import { useMerchant } from "./shell";

const SHOP = [
  ["/merchant", "الرئيسية"],
  ["/merchant/products", "كل المنتجات"],
  ["/merchant/cart", "السلة"],
];
const ACCOUNT = [
  ["/merchant/orders", "الطلبات"],
  ["/merchant/wallet", "محفظتي وكشف الحساب"],
  ["/merchant/pay", "ادفع وارفع الوصل"],
  ["/merchant/account", "بياناتي"],
];

function Column({ title, children, className = "" }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <h2 className="mb-2 text-base font-extrabold">{title}</h2>
      {children}
    </div>
  );
}
const Links = ({ items }: { items: string[][] }) => (
  <ul>
    {items.map(([href, label]) => (
      <li key={href}>
        <Link href={href} className="flex min-h-11 items-center text-[15px] text-white/80 hover:text-white hover:underline lg:min-h-9">
          {label}
        </Link>
      </li>
    ))}
  </ul>
);

// The end of every merchant page: the company, where to go, how to reach it and how to pay.
export function Footer() {
  const { home } = useMerchant();
  const phone = home?.payTo.supportPhone;
  return (
    <footer className="no-print mt-auto border-t-6 border-teal bg-night text-white">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-x-5 gap-y-8 px-4 pt-9 pb-8 lg:grid-cols-[1.5fr_1fr_1.1fr_1.4fr] lg:gap-x-10 lg:pt-12">
        <div className="col-span-2 flex flex-col gap-3 lg:col-span-1">
          <div className="flex items-center gap-3">
            <Logo size={56} />
            <span className="font-display text-3xl leading-none">الأقصى</span>
          </div>
          <p className="max-w-sm text-[15px] leading-relaxed text-white/80">كشاكيل وكراسات ومنتجات ورقية بسعر الجملة، بالقطعة والباكو والكرتونة.</p>
        </div>
        <Column title="تسوّق">
          <Links items={SHOP} />
        </Column>
        <Column title="حسابك">
          <Links items={ACCOUNT} />
        </Column>
        <Column title={phone ? "تواصل معانا" : "طرق الدفع"} className="col-span-2 lg:col-span-1">
          {phone && (
            <a href={`tel:${phone}`} className="mt-1 flex items-center gap-3 rounded-2xl bg-white/10 p-3 hover:bg-white/15">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-stone text-[#2b1e00]">
                <Icon name="phone" size={22} />
              </span>
              <span className="flex flex-col">
                <span className="text-sm text-white/80">كلّم الشركة</span>
                <strong className="text-right text-lg leading-tight" dir="ltr">
                  {phone}
                </strong>
              </span>
            </a>
          )}
          {phone && <h3 className="mt-5 mb-2 text-sm font-bold text-white/80">طرق الدفع</h3>}
          <ul className="flex flex-wrap gap-2">
            {["إنستاباي", "محفظة كاش", "كاش"].map((m) => (
              <li key={m} className="rounded-lg bg-white px-3 py-1.5 text-sm font-bold text-brand">
                {m}
              </li>
            ))}
          </ul>
        </Column>
      </div>
      {/* Extra space on phones for the bar at the bottom */}
      <div className="border-t border-white/15 px-4 pt-4 pb-24 text-center text-sm text-white/70 lg:pb-5">الأقصى لتجار الجملة، كل الحقوق محفوظة ©</div>
    </footer>
  );
}

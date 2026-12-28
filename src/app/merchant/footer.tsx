"use client";

import Link from "next/link";
import { Logo } from "@/components/brand";
import { Icon } from "@/components/icons";
import type { NavItem } from "./top-bar";

const FACEBOOK = "https://www.facebook.com/aqsaforpaper";

// The end of every merchant page: the company and its address, the same links as the header, and Facebook.
export function Footer({ nav }: { nav: NavItem[] }) {
  return (
    <footer className="no-print mt-auto border-t-6 border-teal bg-night text-white">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 pt-9 pb-8 lg:grid-cols-[1.6fr_1.2fr_1fr] lg:gap-14 lg:pt-12 lg:pb-10">
        <div className="flex flex-col gap-3.5">
          <div className="flex items-center gap-3">
            <Logo size={56} />
            <span className="font-display text-3xl leading-none">الأقصى</span>
          </div>
          <p className="max-w-sm text-[15px] leading-relaxed text-white/80">كشاكيل وكراسات ومنتجات ورقية بسعر الجملة، بالقطعة والباكو والكرتونة.</p>
          <address className="flex max-w-sm items-start gap-2 text-[15px] leading-relaxed text-white/80 not-italic">
            <Icon name="pin" className="mt-0.5 text-stone" />
            طلخا، طريق دمياط شربين، أمام موقف طلخا الجديد
          </address>
        </div>
        <nav aria-label="لينكات سريعة">
          <h2 className="mb-1.5 text-base font-extrabold">لينكات سريعة</h2>
          <ul className="grid grid-cols-2 gap-x-6">
            {nav.map((n) => (
              <li key={n.href}>
                <Link href={n.href} className="flex min-h-11 items-center text-[15px] text-white/80 hover:text-white hover:underline lg:min-h-10">
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div>
          <h2 className="mb-3 text-base font-extrabold">تواصل معانا</h2>
          <a href={FACEBOOK} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-3 font-bold hover:underline">
            <span className="grid size-11 place-items-center rounded-xl bg-[#1877f2]">
              <Icon name="facebook" size={22} />
            </span>
            صفحتنا على فيسبوك
          </a>
        </div>
      </div>
      {/* Extra space on phones for the bar at the bottom */}
      <div className="border-t border-white/15 px-4 pt-4 pb-24 text-center text-sm text-white/70 lg:pb-5">الأقصى لتجار الجملة، كل الحقوق محفوظة ©</div>
    </footer>
  );
}

import Link from "next/link";

// The arches from the logo as shop windows, each one full of what the company sells.
function ShopWindows({ className = "" }: { className?: string }) {
  const arch = (x: number) => `M${x} 200V92a50 50 0 0 1 100 0v108z`;
  return (
    <svg viewBox="0 0 400 214" className={className} aria-hidden="true">
      <path d="M8 40h384v160H8z" fill="#d8b25a" />
      <path d="M0 28h400v14H0z" fill="#f0d794" />
      <path d="M8 42h384v5H8z" fill="#b98d38" />
      {[22, 150, 278].map((x) => (
        <g key={x}>
          <path d={arch(x)} fill="#3b1b59" stroke="#f0d794" strokeWidth="8" />
          <path d={`M${x} 140h100v6H${x}z`} fill="#8a63ad" />
        </g>
      ))}
      <circle cx="136" cy="72" r="6" fill="#b98d38" />
      <circle cx="264" cy="72" r="6" fill="#b98d38" />

      {/* Notebooks standing, then a stack */}
      <rect x="34" y="92" width="13" height="48" rx="2" fill="#23a596" />
      <rect x="49" y="84" width="15" height="56" rx="2" fill="#e3b341" />
      <rect x="66" y="96" width="12" height="44" rx="2" fill="#c46a6a" />
      <rect x="82" y="90" width="14" height="51" rx="2" fill="#f1ebf8" transform="rotate(8 89 115)" />
      <path d="M52 94h9M52 99h9M37 102h7" stroke="#2a1240" strokeWidth="2.5" strokeLinecap="round" />
      <rect x="34" y="188" width="76" height="12" rx="2" fill="#5fc4b6" />
      <rect x="38" y="176" width="70" height="12" rx="2" fill="#f1ebf8" />
      <rect x="35" y="164" width="72" height="12" rx="2" fill="#e3b341" />
      <path d="M44 170h18M46 182h18M43 194h18" stroke="#2a1240" strokeWidth="2.5" strokeLinecap="round" />

      {/* Pens and a ruler in a cup, then reams of paper */}
      <path d="M186 96l3-9 4 9v22h-7z" fill="#e3b341" />
      <path d="M197 84l3-9 4 9v34h-7z" fill="#23a596" />
      <rect x="209" y="76" width="10" height="44" fill="#f0d794" transform="rotate(7 214 98)" />
      <path d="M180 108h42l-4 32h-34z" fill="#c46a6a" />
      <path d="M180 108h42l-1 7h-40z" fill="#a95252" />
      <rect x="164" y="172" width="72" height="28" rx="2" fill="#fff" />
      <path d="M164 179h72M164 186h72M164 193h72" stroke="#cfd6e4" strokeWidth="2" />
      <rect x="188" y="172" width="22" height="28" fill="#23a596" />
      <rect x="170" y="158" width="60" height="14" rx="2" fill="#f1ebf8" />
      <path d="M170 163h60M170 168h60" stroke="#cfd6e4" strokeWidth="2" />

      {/* Cartons ready to leave */}
      <rect x="296" y="102" width="34" height="38" rx="2" fill="#d8b25a" />
      <rect x="309" y="102" width="8" height="38" fill="#5e2b8c" />
      <rect x="333" y="114" width="30" height="26" rx="2" fill="#f0d794" />
      <rect x="344" y="114" width="7" height="26" fill="#0f6b63" />
      <rect x="290" y="158" width="76" height="42" rx="2" fill="#c79d45" />
      <rect x="322" y="158" width="12" height="42" fill="#5e2b8c" />
      <rect x="298" y="184" width="16" height="9" rx="1" fill="#f1ebf8" />

      <path d="M0 200h400v14H0z" fill="#0f6b63" />
    </svg>
  );
}

// Who the company is and what it does, first thing on the home page.
export function Hero({ name, discountPct }: { name: string | null; discountPct: number }) {
  return (
    <section className="-mx-4 -mt-5 overflow-hidden border-b-6 border-teal bg-night text-white lg:mx-0 lg:mt-0 lg:grid lg:grid-cols-[1.05fr_1fr] lg:items-end lg:rounded-3xl lg:border-b-0">
      <div className="flex flex-col items-start gap-2 px-4 pt-3 pb-1 lg:gap-3 lg:self-center lg:px-10 lg:py-10">
        <p className="text-[15px] font-bold text-white/85">{name ? `أهلًا، ${name}` : "أهلًا بيك"}</p>
        <h1 className="text-[26px] leading-[1.35] font-extrabold text-balance lg:text-[40px]">كشاكيل وكراسات ومنتجات ورقية بسعر الجملة</h1>
        <p className="max-w-md text-[15px] leading-relaxed text-white/85 lg:text-base">شركة الأقصى بتورّد للتجار بالقطعة والباكو والكرتونة. اطلب من هنا بأسعارك الخاصة، والمخزن يجهّز طلبك، وتدفع على اللي اتجهز بس.</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-3 lg:mt-3">
          <Link href="/merchant/products" className="grid h-12 place-items-center rounded-2xl bg-stone lg:h-[52px] px-7 text-base font-extrabold text-[#2b1e00] hover:bg-[#efc455]">
            تصفّح المنتجات
          </Link>
          {discountPct > 0 && <span className="rounded-xl bg-white px-3.5 py-2 text-[15px] font-extrabold text-red-600">خصمك {discountPct.toLocaleString("ar-EG-u-nu-latn")}%</span>}
        </div>
      </div>
      {/* Phones see the top shelves only, so the last order stays in sight */}
      <div className="aspect-[400/146] overflow-hidden lg:aspect-auto">
        <ShopWindows className="block w-full" />
      </div>
    </section>
  );
}

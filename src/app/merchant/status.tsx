// Order status as the merchant sees it.
export const MSTATUS: Record<string, { label: string; cls: string }> = {
  new: { label: "جديد", cls: "bg-[#eee8f5] text-brand-2" },
  preparing: { label: "بيتجهز", cls: "bg-teal-bg text-teal-2" },
  prepared: { label: "اتجهز", cls: "bg-ok-bg text-ok" },
  prepared_partial: { label: "اتجهز جزئي", cls: "bg-ok-bg text-ok" },
  part_paid: { label: "اتدفع جزء منه", cls: "bg-warn-bg text-warn" },
  paid: { label: "اتدفع بالكامل", cls: "bg-ok-bg text-ok" },
  empty: { label: "ما اتجهزش حاجة", cls: "bg-soft text-muted" },
  cancelled: { label: "ملغي", cls: "bg-[#f1f0f3] text-muted" },
};

export function StatusPill({ s }: { s: string }) {
  const x = MSTATUS[s] ?? MSTATUS.new;
  return <span className={`shrink-0 rounded-xl px-3 py-1 text-[13px] font-bold ${x.cls}`}>{x.label}</span>;
}

// Where the order is now: sent, being prepared, ready.
export function OrderTrack({ status }: { status: string }) {
  if (status === "cancelled") return null;
  const at = status === "new" ? 0 : status === "preparing" ? 1 : 2;
  // Each line stops before the circles on both sides, so it never covers a check mark.
  return (
    <ol className="grid grid-cols-3 rounded-2xl border border-soft-2 bg-white px-2 py-4" aria-label="حالة الأوردر">
      {["اتبعت للمخزن", "بيتجهز", "اتجهز"].map((label, i) => (
        <li key={label} aria-current={i === at ? "step" : undefined} className="relative flex flex-col items-center gap-2 text-center">
          {i > 0 && <span className={`absolute top-3.5 right-[calc(-50%+20px)] h-1 w-[calc(100%-40px)] rounded-full ${i <= at ? "bg-teal" : "bg-soft-2"}`} />}
          <span className={`relative grid size-8 place-items-center rounded-full ${i <= at ? "bg-teal text-white" : "border-2 border-line bg-white"}`}>
            {i <= at && (
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5.5 12.5l4.3 4.3L18.5 8" />
              </svg>
            )}
          </span>
          <span className={`text-[13px] ${i === at ? "font-extrabold text-teal-2" : i < at ? "font-bold" : "text-muted"}`}>{label}</span>
        </li>
      ))}
    </ol>
  );
}

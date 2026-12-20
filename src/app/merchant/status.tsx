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

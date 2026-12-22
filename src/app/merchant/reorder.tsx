"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { qtyAr, type UnitKey } from "@/components/mobile";
import { Confirm } from "@/components/ui";
import { api, num } from "@/lib/api-client";
import { toast } from "@/lib/toast";
import { useMerchant, type CartLine } from "./shell";

type Reorder = {
  lines: CartLine[];
  skipped: { name: string; reason: "unavailable" | "out_of_stock" }[];
  changed: { name: string; from: number; to: number; unit: UnitKey }[];
};

// Fills the cart from an old order. Nothing is ordered until he presses "place order" in the cart.
export function ReorderButton({ id, number, className = "" }: { id: string; number: number; className?: string }) {
  const { cart, setCart } = useMerchant();
  const router = useRouter();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);

  async function fill() {
    setBusy(true);
    try {
      const r = await api<Reorder>("GET", `/api/merchant/orders/${id}/reorder`);
      if (!r.lines.length) {
        toast.error("كل أصناف الأوردر ده مش متاحة دلوقتي.");
      } else {
        const notice = [
          ...r.skipped.map((s) => (s.reason === "out_of_stock" ? `«${s.name}» خلص من المخزن، فما اتضافش.` : `«${s.name}» مبقاش متاح، فما اتضافش.`)),
          ...r.changed.map((c) => `«${c.name}» بقى ${qtyAr(c.to, c.unit)} بدل ${num(c.from)} حسب الكمية المسموحة دلوقتي.`),
        ];
        setCart({ lines: r.lines, editingOrderId: null, editingNumber: null, notes: "", notice });
        toast.ok(`أصناف أوردر #${num(number)} بقت في السلة. راجعها وابعتها.`);
        router.push("/merchant/cart");
      }
    } catch (e) {
      toast.error((e as Error).message);
    }
    setBusy(false);
    setAsk(false);
  }

  return (
    <>
      <button type="button" disabled={busy} onClick={() => (cart.lines.length ? setAsk(true) : fill())} className={`inline-flex items-center justify-center gap-2 font-bold disabled:opacity-60 ${className}`}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v4.5h4.5" />
        </svg>
        {busy ? "لحظة…" : "اطلب تاني"}
      </button>
      <Confirm
        open={ask}
        title="السلة فيها أصناف"
        body={cart.editingOrderId ? `انت بتعدّل أوردر #${num(cart.editingNumber)}. لو كمّلت، التعديل ده هيتساب والأوردر هيفضل زي ما هو.` : `لو كمّلت، الأصناف اللي في السلة هتتشال ويتحط مكانها أصناف أوردر #${num(number)}.`}
        confirmText="أيوه، كمّل"
        busy={busy}
        error={null}
        onConfirm={fill}
        onCancel={() => setAsk(false)}
      />
    </>
  );
}

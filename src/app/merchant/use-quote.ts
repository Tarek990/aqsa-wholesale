"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import type { UnitKey } from "@/components/mobile";

export type QuoteItem = { productId: string; unit: UnitKey; qty: number };
export type QuoteLine =
  | { productId: string; unit: UnitKey; qty: number; available: false }
  | {
      productId: string;
      unit: UnitKey;
      qty: number;
      available: true;
      min: number;
      belowMin: boolean;
      max: number | null;
      maxPacks: number | null;
      aboveMax: boolean;
      maxMessage: string | null;
      unitPrice: number;
      unitNet: number;
      origTotal: number;
      total: number;
    };
export type Quote = { lines: QuoteLine[]; origTotal: number; discount: number; total: number; limitMessage: string | null };

// Asks the server to price the items (prices and discounts are calculated there only).
// `fresh` is false while a newer quote is on its way, so the screen can dim the old numbers.
export function useQuote(items: QuoteItem[], editingOrderId: string | null = null) {
  const key = JSON.stringify({ items, editingOrderId });
  const [state, setState] = useState<{ key: string; quote: Quote } | null>(null);

  useEffect(() => {
    const input = JSON.parse(key) as { items: QuoteItem[]; editingOrderId: string | null };
    if (!input.items.length) return;
    let alive = true;
    const t = setTimeout(() => {
      api<Quote>("POST", "/api/merchant/quote", input)
        .then((quote) => alive && setState({ key, quote }))
        .catch(() => {});
    }, 200);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [key]);

  if (!items.length) return { quote: null, fresh: true };
  return { quote: state?.quote ?? null, fresh: state?.key === key };
}

import { requireRole } from "@/lib/auth";
import { body, handler, json } from "@/lib/http";
import { quoteCart, quoteInput } from "@/server/orders";

// POST /api/merchant/quote  { items: [{ productId, unit, qty }], editingOrderId? }
// Prices the cart with this merchant's discounts. Nothing is saved.
export const POST = handler(async (req) => {
  const me = await requireRole("merchant");
  return json(await quoteCart(me.id, await body(req, quoteInput)));
});

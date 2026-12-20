import { requireRole } from "@/lib/auth";
import { body, handler, json } from "@/lib/http";
import { merchantOrders, orderInput, placeOrder } from "@/server/orders";

// GET  /api/merchant/orders
export const GET = handler(async () => {
  const me = await requireRole("merchant");
  return json(await merchantOrders(me.id));
});

// POST /api/merchant/orders  { items: [{ productId, unit: piece|pack|carton, qty }], notes? }
export const POST = handler(async (req) => {
  const me = await requireRole("merchant");
  return json(await placeOrder(me.id, me.name, await body(req, orderInput)), 201);
});

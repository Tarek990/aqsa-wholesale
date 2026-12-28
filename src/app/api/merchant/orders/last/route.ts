import { requireRole } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { lastOrder } from "@/server/orders";

// GET /api/merchant/orders/last   my newest order that wasn't cancelled (null if none), for "order again" on the home page
export const GET = handler(async () => {
  const me = await requireRole("merchant");
  return json(await lastOrder(me.id));
});

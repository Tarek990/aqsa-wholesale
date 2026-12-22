import { requireRole } from "@/lib/auth";
import { body, handler, json } from "@/lib/http";
import { uuid } from "@/lib/validation";
import { correctInput, correctOrder } from "@/server/orders";

type P = { id: string };

// POST /api/admin/orders/:id/correct  { lines: [{ lineId, qtyPrepared }], extraDiscount, reason }
// Fixes a prepared order: returned or miscounted items, and/or a manual discount.
export const POST = handler<P>(async (req, { params }) => {
  const me = await requireRole("admin");
  const input = await body(req, correctInput);
  return json(await correctOrder(me.id, uuid.parse((await params).id), input));
});

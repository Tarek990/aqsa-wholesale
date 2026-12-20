import { requireRole } from "@/lib/auth";
import { body, handler, json } from "@/lib/http";
import { uuid } from "@/lib/validation";
import { setSpecialDiscounts, specialDiscounts } from "@/server/accounts";

// PUT /api/admin/merchants/:id/special-discounts  { items: [{ productId, discountPct }] }
// Replaces the whole list. Send items: [] to remove them all.
export const PUT = handler<{ id: string }>(async (req, { params }) => {
  const me = await requireRole("admin");
  return json(await setSpecialDiscounts(me.id, uuid.parse((await params).id), await body(req, specialDiscounts)));
});

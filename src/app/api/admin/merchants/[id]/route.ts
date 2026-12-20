import { requireRole } from "@/lib/auth";
import { body, handler, json } from "@/lib/http";
import { uuid } from "@/lib/validation";
import { deleteAccount, getMerchant, merchantUpdate, updateMerchant } from "@/server/accounts";

type P = { id: string };

// GET    /api/admin/merchants/:id   -> details, special discounts, open orders
export const GET = handler<P>(async (_req, { params }) => {
  await requireRole("admin");
  return json(await getMerchant(uuid.parse((await params).id)));
});

// PATCH  /api/admin/merchants/:id   any of { name, phone, shopName, address, notes, discountPct, creditLimit }
export const PATCH = handler<P>(async (req, { params }) => {
  const me = await requireRole("admin");
  const id = uuid.parse((await params).id);
  return json(await updateMerchant(me.id, id, await body(req, merchantUpdate)));
});

// DELETE /api/admin/merchants/:id   deletes him with ALL his orders and payments (cannot be undone)
export const DELETE = handler<P>(async (_req, { params }) => {
  const me = await requireRole("admin");
  return json(await deleteAccount(me.id, uuid.parse((await params).id), "merchant"));
});

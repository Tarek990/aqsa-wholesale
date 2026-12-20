import { requireRole } from "@/lib/auth";
import { body, handler, json } from "@/lib/http";
import { uuid } from "@/lib/validation";
import { deleteAccount, staffUpdate, updateStaff } from "@/server/accounts";

type P = { id: string };

// PATCH  /api/admin/staff/:id  { name?, phone? }
export const PATCH = handler<P>(async (req, { params }) => {
  const me = await requireRole("admin");
  return json(await updateStaff(me.id, uuid.parse((await params).id), await body(req, staffUpdate)));
});

// DELETE /api/admin/staff/:id  only if he never prepared an order
export const DELETE = handler<P>(async (_req, { params }) => {
  const me = await requireRole("admin");
  await deleteAccount(me.id, uuid.parse((await params).id), "storekeeper");
  return json({ ok: true });
});

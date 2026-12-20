import { requireRole } from "@/lib/auth";
import { body, handler, json } from "@/lib/http";
import { uuid } from "@/lib/validation";
import { adminCancelInput, adminCancelOrder } from "@/server/orders";

type P = { id: string };

// POST /api/admin/orders/:id/cancel  { reason? }   only before it is prepared
export const POST = handler<P>(async (req, { params }) => {
  const me = await requireRole("admin");
  const { reason } = await body(req, adminCancelInput);
  return json(await adminCancelOrder(me.id, uuid.parse((await params).id), reason));
});

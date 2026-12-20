import { requireRole } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { uuid } from "@/lib/validation";
import { cancelOwnOrder } from "@/server/orders";

type P = { id: string };

// POST /api/merchant/orders/:id/cancel   only while status = new
export const POST = handler<P>(async (_req, { params }) => {
  const me = await requireRole("merchant");
  return json(await cancelOwnOrder(me.id, me.name, uuid.parse((await params).id)));
});

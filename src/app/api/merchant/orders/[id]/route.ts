import { requireRole } from "@/lib/auth";
import { body, handler, json } from "@/lib/http";
import { uuid } from "@/lib/validation";
import { editOrder, merchantOrder, orderInput } from "@/server/orders";

type P = { id: string };

// GET /api/merchant/orders/:id
export const GET = handler<P>(async (_req, { params }) => {
  const me = await requireRole("merchant");
  return json(await merchantOrder(me.id, uuid.parse((await params).id)));
});

// PUT /api/merchant/orders/:id  same body as placing an order. Only while status = new.
export const PUT = handler<P>(async (req, { params }) => {
  const me = await requireRole("merchant");
  return json(await editOrder(me.id, me.name, uuid.parse((await params).id), await body(req, orderInput)));
});

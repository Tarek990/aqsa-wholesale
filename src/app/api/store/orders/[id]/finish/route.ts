import { requireRole } from "@/lib/auth";
import { body, handler, json } from "@/lib/http";
import { uuid } from "@/lib/validation";
import { finishInput, finishPreparing } from "@/server/orders";

type P = { id: string };

// POST /api/store/orders/:id/finish  { lines: [{ lineId, qtyPrepared }], invoiceImageId? }
export const POST = handler<P>(async (req, { params }) => {
  const me = await requireRole("storekeeper");
  return json(await finishPreparing(me.id, uuid.parse((await params).id), await body(req, finishInput)));
});

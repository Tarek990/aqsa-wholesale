import { requireRole } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { uuid } from "@/lib/validation";
import { startPreparing } from "@/server/orders";

type P = { id: string };

// POST /api/store/orders/:id/start   new -> preparing. After this the merchant can't edit or cancel.
export const POST = handler<P>(async (_req, { params }) => {
  const me = await requireRole("storekeeper");
  return json(await startPreparing(me.id, uuid.parse((await params).id)));
});

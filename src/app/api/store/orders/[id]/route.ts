import { requireRole } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { uuid } from "@/lib/validation";
import { storeOrder } from "@/server/orders";

type P = { id: string };

// GET /api/store/orders/:id   (no prices)
export const GET = handler<P>(async (_req, { params }) => {
  await requireRole("storekeeper");
  return json(await storeOrder(uuid.parse((await params).id)));
});

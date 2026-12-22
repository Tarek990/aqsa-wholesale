import { requireRole } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { uuid } from "@/lib/validation";
import { reorderLines } from "@/server/orders";

type P = { id: string };

// GET /api/merchant/orders/:id/reorder   what can be ordered again today (nothing is ordered yet)
export const GET = handler<P>(async (_req, { params }) => {
  const me = await requireRole("merchant");
  return json(await reorderLines(me.id, uuid.parse((await params).id)));
});

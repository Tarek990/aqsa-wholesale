import { requireRole } from "@/lib/auth";
import { body, handler, json } from "@/lib/http";
import { uuid } from "@/lib/validation";
import { rejectInput, rejectPayment } from "@/server/payments";

type P = { id: string };

// POST /api/admin/payments/:id/reject  { reason? }
export const POST = handler<P>(async (req, { params }) => {
  const me = await requireRole("admin");
  const { reason } = await body(req, rejectInput);
  return json(await rejectPayment(me.id, uuid.parse((await params).id), reason));
});

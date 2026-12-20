import { requireRole } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { uuid } from "@/lib/validation";
import { approvePayment } from "@/server/payments";

type P = { id: string };

// POST /api/admin/payments/:id/approve
export const POST = handler<P>(async (_req, { params }) => {
  const me = await requireRole("admin");
  return json(await approvePayment(me.id, uuid.parse((await params).id)));
});

import { requireRole } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { uuid } from "@/lib/validation";
import { adminOrder } from "@/server/orders";

type P = { id: string };

// GET /api/admin/orders/:id
export const GET = handler<P>(async (_req, { params }) => {
  await requireRole("admin");
  return json(await adminOrder(uuid.parse((await params).id)));
});

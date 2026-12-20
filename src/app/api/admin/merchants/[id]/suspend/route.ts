import { requireRole } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { uuid } from "@/lib/validation";
import { suspendMerchant } from "@/server/accounts";

// POST /api/admin/merchants/:id/suspend  -> blocks login, cancels his unprepared orders
export const POST = handler<{ id: string }>(async (_req, { params }) => {
  const me = await requireRole("admin");
  return json(await suspendMerchant(me.id, uuid.parse((await params).id)));
});

import { requireRole } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { uuid } from "@/lib/validation";
import { activateAccount, getMerchant } from "@/server/accounts";

// POST /api/admin/merchants/:id/activate
export const POST = handler<{ id: string }>(async (_req, { params }) => {
  const me = await requireRole("admin");
  const id = uuid.parse((await params).id);
  await activateAccount(me.id, id, "merchant");
  return json(await getMerchant(id));
});

import { requireRole } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { uuid } from "@/lib/validation";
import { activateAccount } from "@/server/accounts";

// POST /api/admin/staff/:id/activate
export const POST = handler<{ id: string }>(async (_req, { params }) => {
  const me = await requireRole("admin");
  await activateAccount(me.id, uuid.parse((await params).id), "storekeeper");
  return json({ ok: true });
});

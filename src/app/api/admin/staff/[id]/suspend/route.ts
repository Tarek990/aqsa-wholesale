import { requireRole } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { uuid } from "@/lib/validation";
import { suspendStaff } from "@/server/accounts";

// POST /api/admin/staff/:id/suspend  -> orders he was preparing go back to "new"
export const POST = handler<{ id: string }>(async (_req, { params }) => {
  const me = await requireRole("admin");
  await suspendStaff(me.id, uuid.parse((await params).id));
  return json({ ok: true });
});

import { requireRole } from "@/lib/auth";
import { body, handler, json } from "@/lib/http";
import { uuid } from "@/lib/validation";
import { passwordReset, resetPassword } from "@/server/accounts";

// POST /api/admin/merchants/:id/password  { password }  -> also logs him out everywhere
export const POST = handler<{ id: string }>(async (req, { params }) => {
  const me = await requireRole("admin");
  const { password } = await body(req, passwordReset);
  await resetPassword(me.id, uuid.parse((await params).id), "merchant", password);
  return json({ ok: true });
});

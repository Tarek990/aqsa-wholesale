import { requireRole } from "@/lib/auth";
import { body, handler, json } from "@/lib/http";
import { createStaff, listStaff, staffCreate } from "@/server/accounts";

// GET  /api/admin/staff   -> storekeepers
export const GET = handler(async () => {
  await requireRole("admin");
  return json(await listStaff());
});

// POST /api/admin/staff  { name, phone, password }
export const POST = handler(async (req) => {
  const me = await requireRole("admin");
  return json(await createStaff(me.id, await body(req, staffCreate)), 201);
});

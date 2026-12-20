import { requireRole } from "@/lib/auth";
import { body, handler, json } from "@/lib/http";
import { categoryInput, createCategory, listCategories } from "@/server/catalog";

// GET  /api/admin/categories
export const GET = handler(async () => {
  await requireRole("admin");
  return json(await listCategories());
});

// POST /api/admin/categories  { name, sortOrder? }
export const POST = handler(async (req) => {
  const me = await requireRole("admin");
  return json(await createCategory(me.id, await body(req, categoryInput)), 201);
});

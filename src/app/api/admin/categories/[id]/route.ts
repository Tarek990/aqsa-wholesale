import { requireRole } from "@/lib/auth";
import { body, handler, json } from "@/lib/http";
import { uuid } from "@/lib/validation";
import { categoryInput, deleteCategory, updateCategory } from "@/server/catalog";

type P = { id: string };

// PATCH  /api/admin/categories/:id  { name?, sortOrder? }
export const PATCH = handler<P>(async (req, { params }) => {
  const me = await requireRole("admin");
  return json(await updateCategory(me.id, uuid.parse((await params).id), await body(req, categoryInput.partial())));
});

// DELETE /api/admin/categories/:id  only if it has no products
export const DELETE = handler<P>(async (_req, { params }) => {
  const me = await requireRole("admin");
  await deleteCategory(me.id, uuid.parse((await params).id));
  return json({ ok: true });
});

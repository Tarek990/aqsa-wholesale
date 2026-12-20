import { requireRole } from "@/lib/auth";
import { body, handler, json } from "@/lib/http";
import { uuid } from "@/lib/validation";
import { deleteProduct, getProduct, productUpdate, updateProduct } from "@/server/catalog";

type P = { id: string };

// GET    /api/admin/products/:id
export const GET = handler<P>(async (_req, { params }) => {
  await requireRole("admin");
  return json(await getProduct(uuid.parse((await params).id)));
});

// PATCH  /api/admin/products/:id  any product field. New prices apply to new orders only.
export const PATCH = handler<P>(async (req, { params }) => {
  const me = await requireRole("admin");
  return json(await updateProduct(me.id, uuid.parse((await params).id), await body(req, productUpdate)));
});

// DELETE /api/admin/products/:id  only if never ordered (otherwise hide it: PATCH { visible: false })
export const DELETE = handler<P>(async (_req, { params }) => {
  const me = await requireRole("admin");
  await deleteProduct(me.id, uuid.parse((await params).id));
  return json({ ok: true });
});

import { requireRole } from "@/lib/auth";
import { body, handler, json } from "@/lib/http";
import { uuid } from "@/lib/validation";
import { createProduct, listProducts, productCreate } from "@/server/catalog";

// GET  /api/admin/products?q=&categoryId=&visible=true|false
export const GET = handler(async (req) => {
  await requireRole("admin");
  const sp = new URL(req.url).searchParams;
  const visible = sp.get("visible");
  const categoryId = sp.get("categoryId");
  return json(
    await listProducts({
      q: sp.get("q")?.trim() || undefined,
      categoryId: categoryId ? uuid.parse(categoryId) : undefined,
      visible: visible === "true" ? true : visible === "false" ? false : undefined,
    }),
  );
});

// POST /api/admin/products  { name, categoryId, size?, imageUrl?, piecePrice, packPrice, cartonPrice,
//                             piecesPerPack, packsPerCarton, minPacks?, visible? }   (prices in pounds)
export const POST = handler(async (req) => {
  const me = await requireRole("admin");
  return json(await createProduct(me.id, await body(req, productCreate)), 201);
});

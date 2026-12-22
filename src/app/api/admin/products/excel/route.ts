import { requireRole } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { applyImport, exportProducts, previewImport } from "@/server/products-excel";

// GET  /api/admin/products/excel   all products as an Excel file, ready to edit and upload
export const GET = handler(async () => {
  await requireRole("admin");
  return new Response(new Uint8Array(await exportProducts()), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="products.xlsx"',
      "Cache-Control": "private, no-store",
    },
  });
});

// POST /api/admin/products/excel   multipart "file": what would change (nothing is saved)
export const POST = handler(async (req) => {
  await requireRole("admin");
  return json(await previewImport(req));
});

// PUT  /api/admin/products/excel   multipart "file" + the preview's "token": saves it
export const PUT = handler(async (req) => {
  const me = await requireRole("admin");
  return json(await applyImport(me.id, req));
});

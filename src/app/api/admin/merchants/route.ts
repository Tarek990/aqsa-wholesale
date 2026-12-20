import { requireRole } from "@/lib/auth";
import { body, handler, json } from "@/lib/http";
import { createMerchant, listMerchants, merchantCreate } from "@/server/accounts";

// GET  /api/admin/merchants?q=&status=active|suspended
export const GET = handler(async (req) => {
  await requireRole("admin");
  const sp = new URL(req.url).searchParams;
  const status = sp.get("status");
  return json(
    await listMerchants({
      q: sp.get("q")?.trim() || undefined,
      status: status === "active" || status === "suspended" ? status : undefined,
    }),
  );
});

// POST /api/admin/merchants  { name, phone, password, shopName?, address?, notes?, discountPct?, creditLimit? }
export const POST = handler(async (req) => {
  const me = await requireRole("admin");
  return json(await createMerchant(me.id, await body(req, merchantCreate)), 201);
});

import { requireRole } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { merchantCatalog } from "@/server/orders";

// GET /api/merchant/catalog   visible products with this merchant's prices
export const GET = handler(async () => {
  const me = await requireRole("merchant");
  return json(await merchantCatalog(me.id));
});

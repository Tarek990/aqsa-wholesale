import { requireRole } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { merchantStatement } from "@/server/payments";

// GET /api/merchant/statement   totals + every order and payment
export const GET = handler(async () => {
  const me = await requireRole("merchant");
  return json(await merchantStatement(me.id));
});

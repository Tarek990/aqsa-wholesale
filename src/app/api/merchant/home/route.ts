import { requireRole } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { unreadCount } from "@/server/notifications";
import { merchantHome } from "@/server/payments";

// GET /api/merchant/home   name, discount, balance, credit limit, where to pay, unread notifications
export const GET = handler(async () => {
  const me = await requireRole("merchant");
  return json({ ...(await merchantHome(me.id)), unread: await unreadCount(me.id) });
});

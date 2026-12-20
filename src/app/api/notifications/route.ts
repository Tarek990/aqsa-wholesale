import { requireRole } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { markAllRead, myNotifications } from "@/server/notifications";

// GET  /api/notifications   my latest 100 + unread count (any role)
export const GET = handler(async () => {
  const me = await requireRole();
  return json(await myNotifications(me.id));
});

// POST /api/notifications   mark all as read
export const POST = handler(async () => {
  const me = await requireRole();
  return json(await markAllRead(me.id));
});

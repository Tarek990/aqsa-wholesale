import { requireRole } from "@/lib/auth";
import { body, handler, json } from "@/lib/http";
import { subscribe, subscribeInput, unsubscribe, unsubscribeInput, vapidKeys } from "@/server/push";

// GET    /api/push   the public key a browser needs to subscribe
export const GET = handler(async () => {
  await requireRole();
  return json({ publicKey: vapidKeys().publicKey });
});

// POST   /api/push   { endpoint, keys: { p256dh, auth } }   this device gets my notifications
export const POST = handler(async (req) => {
  const me = await requireRole();
  return json(await subscribe(me.id, await body(req, subscribeInput)), 201);
});

// DELETE /api/push   { endpoint }   this device stops getting them
export const DELETE = handler(async (req) => {
  const me = await requireRole();
  return json(await unsubscribe(me.id, (await body(req, unsubscribeInput)).endpoint));
});

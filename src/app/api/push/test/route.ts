import { requireRole } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { sendTest } from "@/server/push";

// POST /api/push/test   sends a trial notification to my own devices
export const POST = handler(async () => {
  const me = await requireRole();
  return json(await sendTest(me.id));
});

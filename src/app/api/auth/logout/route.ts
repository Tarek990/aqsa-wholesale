import { clearSession } from "@/lib/auth";
import { handler, json } from "@/lib/http";

// POST /api/auth/logout
export const POST = handler(async () => {
  await clearSession();
  return json({ ok: true });
});

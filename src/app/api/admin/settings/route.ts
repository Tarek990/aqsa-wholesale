import { requireRole } from "@/lib/auth";
import { body, handler, json } from "@/lib/http";
import { getSettings, settingsInput, updateSettings } from "@/server/settings";

// GET   /api/admin/settings
export const GET = handler(async () => {
  await requireRole("admin");
  return json(await getSettings());
});

// PATCH /api/admin/settings  { companyName?, instapayNumber?, walletNumber?, supportPhone? }
export const PATCH = handler(async (req) => {
  const me = await requireRole("admin");
  return json(await updateSettings(me.id, await body(req, settingsInput)));
});

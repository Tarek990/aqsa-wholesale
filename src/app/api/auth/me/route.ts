import { requireRole } from "@/lib/auth";
import { handler, json } from "@/lib/http";

// GET /api/auth/me  -> the logged-in account
export const GET = handler(async () => json(await requireRole()));

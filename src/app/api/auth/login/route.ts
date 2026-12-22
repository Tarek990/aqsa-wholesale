import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { checkThrottle, clearFails, createSession, recordFail, verifyPassword } from "@/lib/auth";
import { ApiError, body, handler, json } from "@/lib/http";
import * as v from "@/lib/validation";

const input = z.object({ phone: v.phone, password: z.string().transform(v.stripSpaces).pipe(z.string().min(1, "اكتب الباسورد.").max(100)) });

// POST /api/auth/login  { phone, password }  -> sets the session cookie
export const POST = handler(async (req) => {
  const { phone, password } = await body(req, input);
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
  const key = `${phone}|${ip}`;
  await checkThrottle(key);

  const db = await getDb();
  const [u] = await db.select().from(users).where(eq(users.phone, phone));
  const ok = await verifyPassword(password, u?.passwordHash ?? null);
  if (!u || !ok) {
    await recordFail(key);
    throw new ApiError(401, "bad_credentials", "رقم الموبايل أو الباسورد غلط.");
  }
  if (!u.active) throw new ApiError(403, "suspended", "الحساب ده موقوف. كلّم الشركة.");

  await clearFails(key);
  // Logging in is not a change to the account, so it must not move it up the lists.
  await db.update(users).set({ lastLoginAt: new Date(), updatedAt: sql`${users.updatedAt}` }).where(eq(users.id, u.id));
  await createSession(u);
  return json({ id: u.id, role: u.role, name: u.name, phone: u.phone });
});

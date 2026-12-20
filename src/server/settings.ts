import "server-only";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { orders, payments, products, settings, users } from "@/db/schema";
import { DEFAULT_SETTINGS } from "@/db/seed";
import { audit } from "./common";

const text = z.string().trim().max(200);
export const settingsInput = z
  .object({
    companyName: text.min(1, "اكتب اسم الشركة."),
    instapayNumber: text,
    walletNumber: text,
    supportPhone: text,
  })
  .partial();

export async function getSettings() {
  const db = await getDb();
  const rows = await db.select().from(settings);
  const out: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const r of rows) out[r.key] = r.value;
  return out;
}

export async function updateSettings(actorId: string, input: z.infer<typeof settingsInput>) {
  const db = await getDb();
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) continue;
    await db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
  }
  await audit(db, actorId, "update", "settings", null, input);
  return getSettings();
}

export async function overview() {
  const db = await getDb();
  const one = async (q: ReturnType<typeof sql>) => {
    const res = await db.execute(q);
    const row = (res as unknown as { rows: Record<string, unknown>[] }).rows[0];
    return Number(Object.values(row)[0] ?? 0);
  };
  const [merchants, activeMerchants, storekeepers, productCount, newOrders, preparing, pendingPayments, owed] =
    await Promise.all([
      one(sql`select count(*) from ${users} where ${users.role} = 'merchant'`),
      one(sql`select count(*) from ${users} where ${users.role} = 'merchant' and ${users.active}`),
      one(sql`select count(*) from ${users} where ${users.role} = 'storekeeper' and ${users.active}`),
      one(sql`select count(*) from ${products}`),
      one(sql`select count(*) from ${orders} where ${orders.status} = 'new'`),
      one(sql`select count(*) from ${orders} where ${orders.status} = 'preparing'`),
      one(sql`select count(*) from ${payments} where ${payments.status} = 'pending'`),
      one(
        sql`select coalesce((select sum(${orders.finalTotal}) from ${orders} where ${orders.status} = 'prepared'),0) - coalesce((select sum(${payments.amount}) from ${payments} where ${payments.status} = 'approved'),0)`,
      ),
    ]);
  return {
    merchants,
    activeMerchants,
    storekeepers,
    products: productCount,
    newOrders,
    preparingOrders: preparing,
    pendingPayments,
    totalOwed: owed / 100,
  };
}

// Adds what the system needs to start: the 3 test accounts and default settings.
// Safe to run many times: it only adds what is missing and never overwrites your edits.
// No products, categories or orders are added: you create those from the dashboard.

import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import type { DB } from "./index";
import { merchantProfiles, settings, users } from "./schema";

// Test accounts for the testing phase. Change or remove them before going live
// (set SEED_TEST_ACCOUNTS=false on the live server).
export const TEST_ACCOUNTS = [
  { role: "admin", name: "الأدمن (تجربة)", phone: "01000000001", password: "Admin@123" },
  { role: "merchant", name: "تاجر تجربة", phone: "01000000002", password: "Merchant@123" },
  { role: "storekeeper", name: "أمين مخزن تجربة", phone: "01000000003", password: "Store@123" },
] as const;

export const DEFAULT_SETTINGS: Record<string, unknown> = {
  companyName: "الأقصى",
  instapayNumber: "",
  walletNumber: "",
  supportPhone: "",
};

export async function seed(db: DB) {
  if (process.env.SEED_TEST_ACCOUNTS !== "false") {
    for (const acc of TEST_ACCOUNTS) {
      const existing = await db.select({ id: users.id }).from(users).where(eq(users.phone, acc.phone));
      if (existing.length) continue;
      const [u] = await db
        .insert(users)
        .values({
          role: acc.role,
          name: acc.name,
          phone: acc.phone,
          passwordHash: await bcrypt.hash(acc.password, 10),
        })
        .returning({ id: users.id });
      if (acc.role === "merchant") {
        await db.insert(merchantProfiles).values({ userId: u.id, shopName: "محل تجربة", discountBp: 0 });
      }
    }
  }

  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    await db.insert(settings).values({ key, value }).onConflictDoNothing();
  }
}

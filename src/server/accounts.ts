import "server-only";
import { and, asc, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import {
  merchantProductDiscounts,
  merchantProfiles,
  orders,
  payments,
  products,
  pushSubscriptions,
  users,
} from "@/db/schema";
import { errors } from "@/lib/http";
import { hashPassword, type Role } from "@/lib/auth";
import { toBp, toPct, toPiasters, toPounds } from "@/lib/money";
import * as v from "@/lib/validation";
import { activeStorekeeperIds, audit, notify } from "./common";

/* ───────────── Input shapes ───────────── */

const merchantFields = z.object({
  name: v.name,
  phone: v.phone,
  password: v.password,
  shopName: v.optionalText,
  address: v.optionalText,
  notes: v.optionalText,
  discountPct: v.percent,
  creditLimit: v.money.nullable().optional(), // pounds; null/absent = no cap
});
export const merchantCreate = merchantFields.extend({ discountPct: v.percent.default(0) });
// Defaults only on create: an update must not reset the discount when it isn't sent.
export const merchantUpdate = merchantFields.omit({ password: true }).partial();

export const staffCreate = z.object({ name: v.name, phone: v.phone, password: v.password });
export const staffUpdate = staffCreate.omit({ password: true }).partial();

export const passwordReset = z.object({ password: v.password });

export const specialDiscounts = z.object({
  items: z
    .array(z.object({ productId: v.uuid, discountPct: v.percent }))
    .max(500)
    .refine((items) => new Set(items.map((i) => i.productId)).size === items.length, "نفس المنتج متكرر."),
});

// One phone number = one account, whatever its type. Says who has it and where to find him.
async function assertPhoneFree(phone: string | undefined, exceptId?: string) {
  if (phone === undefined) return;
  const db = await getDb();
  const [u] = await db.select({ id: users.id, name: users.name, role: users.role, active: users.active }).from(users).where(eq(users.phone, phone));
  if (!u || u.id === exceptId) return;
  const where = { admin: "وده حساب الأدمن", merchant: "وهتلاقيه في صفحة التجار", storekeeper: "وهتلاقيه في صفحة أمناء المخزن" }[u.role];
  const message = `الرقم ده متسجّل باسم «${u.name}»${u.active ? "" : " (حسابه موقوف)"}، ${where}. اكتب رقم تاني.`;
  throw errors.conflict(message, { phone: message });
}

/* ───────────── Merchants ───────────── */

// What the merchant owes: prepared orders minus approved payments (piasters).
const orderedSql = sql<number>`coalesce((select sum(${orders.finalTotal}) from ${orders} where ${orders.merchantId} = ${users.id} and ${orders.status} = 'prepared'), 0)::bigint`;
const paidSql = sql<number>`coalesce((select sum(${payments.amount}) from ${payments} where ${payments.merchantId} = ${users.id} and ${payments.status} = 'approved'), 0)::bigint`;
const specialCountSql = sql<number>`(select count(*) from ${merchantProductDiscounts} where ${merchantProductDiscounts.merchantId} = ${users.id})::int`;
const openOrdersSql = sql<number>`(select count(*) from ${orders} where ${orders.merchantId} = ${users.id} and ${orders.status} in ('new','preparing'))::int`;
const totalOrdersSql = sql<number>`(select count(*) from ${orders} where ${orders.merchantId} = ${users.id})::int`;
const totalPaymentsSql = sql<number>`(select count(*) from ${payments} where ${payments.merchantId} = ${users.id})::int`;

function shapeMerchant(r: {
  id: string;
  name: string;
  phone: string;
  active: boolean;
  createdAt: Date;
  lastLoginAt: Date | null;
  shopName: string | null;
  address: string | null;
  notes: string | null;
  discountBp: number | null;
  creditLimit: number | null;
  ordered: number;
  paid: number;
  specialCount: number;
  openOrders: number;
  totalOrders: number;
  totalPayments: number;
}) {
  const balance = Number(r.ordered) - Number(r.paid);
  return {
    id: r.id,
    name: r.name,
    phone: r.phone,
    active: r.active,
    shopName: r.shopName,
    address: r.address,
    notes: r.notes,
    discountPct: toPct(r.discountBp ?? 0),
    creditLimit: r.creditLimit == null ? null : toPounds(r.creditLimit),
    balance: toPounds(balance), // what he owes now
    specialDiscountCount: Number(r.specialCount),
    openOrders: Number(r.openOrders),
    totalOrders: Number(r.totalOrders),
    totalPayments: Number(r.totalPayments),
    createdAt: r.createdAt,
    lastLoginAt: r.lastLoginAt,
  };
}

function merchantSelect() {
  return {
    id: users.id,
    name: users.name,
    phone: users.phone,
    active: users.active,
    createdAt: users.createdAt,
    lastLoginAt: users.lastLoginAt,
    shopName: merchantProfiles.shopName,
    address: merchantProfiles.address,
    notes: merchantProfiles.notes,
    discountBp: merchantProfiles.discountBp,
    creditLimit: merchantProfiles.creditLimit,
    ordered: orderedSql,
    paid: paidSql,
    specialCount: specialCountSql,
    openOrders: openOrdersSql,
    totalOrders: totalOrdersSql,
    totalPayments: totalPaymentsSql,
  };
}

export async function listMerchants(opts: { q?: string; status?: "active" | "suspended" }) {
  const db = await getDb();
  const conds = [eq(users.role, "merchant")];
  if (opts.status) conds.push(eq(users.active, opts.status === "active"));
  if (opts.q) {
    const like = `%${opts.q}%`;
    conds.push(or(ilike(users.name, like), ilike(users.phone, like), ilike(merchantProfiles.shopName, like))!);
  }
  const rows = await db
    .select(merchantSelect())
    .from(users)
    .leftJoin(merchantProfiles, eq(merchantProfiles.userId, users.id))
    .where(and(...conds))
    // Latest action first: his details, his orders or his payments.
    .orderBy(
      desc(sql`greatest(${users.updatedAt}, ${merchantProfiles.updatedAt},
        (select max(${orders.updatedAt}) from ${orders} where ${orders.merchantId} = ${users.id}),
        (select max(${payments.updatedAt}) from ${payments} where ${payments.merchantId} = ${users.id}))`),
      desc(users.createdAt),
    );
  return rows.map(shapeMerchant);
}

export async function getMerchant(id: string) {
  const db = await getDb();
  const [row] = await db
    .select(merchantSelect())
    .from(users)
    .leftJoin(merchantProfiles, eq(merchantProfiles.userId, users.id))
    .where(and(eq(users.id, id), eq(users.role, "merchant")));
  if (!row) throw errors.notFound("التاجر");
  const specials = await db
    .select({
      productId: merchantProductDiscounts.productId,
      productName: products.name,
      discountBp: merchantProductDiscounts.discountBp,
    })
    .from(merchantProductDiscounts)
    .innerJoin(products, eq(products.id, merchantProductDiscounts.productId))
    .where(eq(merchantProductDiscounts.merchantId, id))
    .orderBy(asc(products.name));
  const open = await db
    .select({ id: orders.id, number: orders.number, status: orders.status })
    .from(orders)
    .where(and(eq(orders.merchantId, id), inArray(orders.status, ["new", "preparing"])));
  return {
    ...shapeMerchant(row),
    specialDiscounts: specials.map((s) => ({ productId: s.productId, productName: s.productName, discountPct: toPct(s.discountBp) })),
    openOrderList: open,
  };
}

export async function createMerchant(actorId: string, input: z.infer<typeof merchantCreate>) {
  await assertPhoneFree(input.phone);
  const db = await getDb();
  const id = await db.transaction(async (tx) => {
    const [u] = await tx
      .insert(users)
      .values({ role: "merchant", name: input.name, phone: input.phone, passwordHash: await hashPassword(input.password) })
      .returning({ id: users.id });
    await tx.insert(merchantProfiles).values({
      userId: u.id,
      shopName: input.shopName ?? null,
      address: input.address ?? null,
      notes: input.notes ?? null,
      discountBp: toBp(input.discountPct),
      creditLimit: input.creditLimit == null ? null : toPiasters(input.creditLimit),
    });
    await audit(tx, actorId, "create", "merchant", u.id, { name: input.name, phone: input.phone });
    return u.id;
  });
  return getMerchant(id);
}

export async function updateMerchant(actorId: string, id: string, input: z.infer<typeof merchantUpdate>) {
  const db = await getDb();
  await getMerchant(id);
  await assertPhoneFree(input.phone, id);
  await db.transaction(async (tx) => {
    const userPatch: Partial<typeof users.$inferInsert> = {};
    if (input.name !== undefined) userPatch.name = input.name;
    if (input.phone !== undefined) userPatch.phone = input.phone;
    if (Object.keys(userPatch).length) await tx.update(users).set(userPatch).where(eq(users.id, id));

    const profilePatch: Partial<typeof merchantProfiles.$inferInsert> = {};
    if (input.shopName !== undefined) profilePatch.shopName = input.shopName;
    if (input.address !== undefined) profilePatch.address = input.address;
    if (input.notes !== undefined) profilePatch.notes = input.notes;
    if (input.discountPct !== undefined) profilePatch.discountBp = toBp(input.discountPct);
    if (input.creditLimit !== undefined)
      profilePatch.creditLimit = input.creditLimit === null ? null : toPiasters(input.creditLimit);
    if (Object.keys(profilePatch).length)
      await tx
        .insert(merchantProfiles)
        .values({ userId: id, ...profilePatch })
        .onConflictDoUpdate({ target: merchantProfiles.userId, set: { ...profilePatch, updatedAt: new Date() } });

    await audit(tx, actorId, "update", "merchant", id, input);
  });
  return getMerchant(id);
}

export async function setSpecialDiscounts(actorId: string, id: string, input: z.infer<typeof specialDiscounts>) {
  const db = await getDb();
  await getMerchant(id);
  if (input.items.length) {
    const found = await db
      .select({ id: products.id })
      .from(products)
      .where(inArray(products.id, input.items.map((i) => i.productId)));
    if (found.length !== input.items.length) throw errors.badRequest("في منتج من المنتجات مش موجود.");
  }
  await db.transaction(async (tx) => {
    await tx.delete(merchantProductDiscounts).where(eq(merchantProductDiscounts.merchantId, id));
    if (input.items.length)
      await tx
        .insert(merchantProductDiscounts)
        .values(input.items.map((i) => ({ merchantId: id, productId: i.productId, discountBp: toBp(i.discountPct) })));
    await tx.update(users).set({ updatedAt: new Date() }).where(eq(users.id, id));
    await audit(tx, actorId, "set_special_discounts", "merchant", id, input.items);
  });
  return getMerchant(id);
}

// Suspend: can't log in or order. Orders not yet prepared are cancelled and everyone is notified.
// Statement and debt stay as they are.
export async function suspendMerchant(actorId: string, id: string) {
  const db = await getDb();
  const m = await getMerchant(id);
  if (!m.active) throw errors.conflict("التاجر موقوف بالفعل.");
  const cancelled = await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({ active: false, sessionVersion: sql`${users.sessionVersion} + 1` })
      .where(eq(users.id, id));
    const rows = await tx
      .update(orders)
      .set({ status: "cancelled", cancelledAt: new Date(), cancelledBy: actorId, cancelReason: "إيقاف حساب التاجر" })
      .where(and(eq(orders.merchantId, id), inArray(orders.status, ["new", "preparing"])))
      .returning({ number: orders.number });
    const nums = rows.map((r) => r.number);
    if (nums.length) {
      const list = nums.map((n) => `#${n}`).join("، ");
      await notify(tx, await activeStorekeeperIds(tx), "أوردرات اتلغت", `اتلغت أوردرات ${m.name}: ${list}. ما تجهزهاش.`);
      await notify(tx, [id], "أوردرات اتلغت", `اتلغت أوردراتك اللي لسه ما اتجهزتش: ${list}.`);
    }
    await audit(tx, actorId, "suspend", "merchant", id, { cancelledOrders: nums });
    return nums;
  });
  return { merchant: await getMerchant(id), cancelledOrders: cancelled };
}

/* ───────────── Shared account actions ───────────── */

async function getAccount(id: string, role: Role) {
  const db = await getDb();
  const [u] = await db.select().from(users).where(and(eq(users.id, id), eq(users.role, role)));
  if (!u) throw errors.notFound(role === "merchant" ? "التاجر" : "أمين المخزن");
  return u;
}

export async function activateAccount(actorId: string, id: string, role: Role) {
  const db = await getDb();
  const u = await getAccount(id, role);
  if (u.active) throw errors.conflict("الحساب مفعّل بالفعل.");
  await db.update(users).set({ active: true }).where(eq(users.id, id));
  await audit(db, actorId, "activate", role, id);
}

export async function resetPassword(actorId: string, id: string, role: Role, password: string) {
  const db = await getDb();
  await getAccount(id, role);
  await db
    .update(users)
    .set({ passwordHash: await hashPassword(password), sessionVersion: sql`${users.sessionVersion} + 1` })
    .where(eq(users.id, id));
  // Logged out everywhere, so his devices stop getting notifications until he logs in again.
  await db.delete(pushSubscriptions).where(eq(pushSubscriptions.userId, id));
  await audit(db, actorId, "reset_password", role, id);
}

// Merchant: deleted together with ALL his orders, payments, notifications and special discounts (Tarek's decision).
// Storekeeper: only if he never prepared an order (otherwise suspend).
export async function deleteAccount(actorId: string, id: string, role: Role) {
  const db = await getDb();
  const u = await getAccount(id, role);
  if (role === "merchant") {
    return db.transaction(async (tx) => {
      const pays = await tx.delete(payments).where(eq(payments.merchantId, id)).returning({ id: payments.id });
      const ords = await tx.delete(orders).where(eq(orders.merchantId, id)).returning({ number: orders.number });
      await tx.delete(users).where(eq(users.id, id));
      const result = { deletedOrders: ords.length, deletedPayments: pays.length };
      await audit(tx, actorId, "delete", role, id, { name: u.name, phone: u.phone, ...result, orderNumbers: ords.map((o) => o.number) });
      return result;
    });
  }
  if (role === "storekeeper") {
    const [{ n }] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(orders)
      .where(eq(orders.preparedBy, id));
    if (Number(n) > 0) throw errors.conflict("أمين المخزن ده جهّز أوردرات قبل كده، فمينفعش يتحذف. اعمله إيقاف بدل الحذف.");
  }
  await db.transaction(async (tx) => {
    await tx.delete(users).where(eq(users.id, id));
    await audit(tx, actorId, "delete", role, id, { name: u.name, phone: u.phone });
  });
  return { deletedOrders: 0, deletedPayments: 0 };
}

/* ───────────── Storekeepers ───────────── */

function shapeStaff(u: typeof users.$inferSelect) {
  return { id: u.id, name: u.name, phone: u.phone, active: u.active, createdAt: u.createdAt, lastLoginAt: u.lastLoginAt };
}

export async function listStaff() {
  const db = await getDb();
  const rows = await db.select().from(users).where(eq(users.role, "storekeeper")).orderBy(
    // Latest action first: his account, or an order he started or finished.
    desc(sql`greatest(${users.updatedAt}, (select max(greatest(${orders.preparingStartedAt}, ${orders.preparedAt})) from ${orders} where ${orders.preparedBy} = ${users.id}))`),
    desc(users.createdAt),
  );
  return rows.map(shapeStaff);
}

export async function createStaff(actorId: string, input: z.infer<typeof staffCreate>) {
  await assertPhoneFree(input.phone);
  const db = await getDb();
  const [u] = await db
    .insert(users)
    .values({ role: "storekeeper", name: input.name, phone: input.phone, passwordHash: await hashPassword(input.password) })
    .returning();
  await audit(db, actorId, "create", "storekeeper", u.id, { name: u.name, phone: u.phone });
  return shapeStaff(u);
}

export async function updateStaff(actorId: string, id: string, input: z.infer<typeof staffUpdate>) {
  const db = await getDb();
  await getAccount(id, "storekeeper");
  await assertPhoneFree(input.phone, id);
  const [u] = await db.update(users).set(input).where(eq(users.id, id)).returning();
  await audit(db, actorId, "update", "storekeeper", id, input);
  return shapeStaff(u);
}

export async function suspendStaff(actorId: string, id: string) {
  const db = await getDb();
  const u = await getAccount(id, "storekeeper");
  if (!u.active) throw errors.conflict("الحساب موقوف بالفعل.");
  await db
    .update(users)
    .set({ active: false, sessionVersion: sql`${users.sessionVersion} + 1` })
    .where(eq(users.id, id));
  // Orders he was preparing go back to "new" so another storekeeper can take them.
  await db
    .update(orders)
    .set({ status: "new", preparedBy: null, preparingStartedAt: null })
    .where(and(eq(orders.preparedBy, id), eq(orders.status, "preparing")));
  await audit(db, actorId, "suspend", "storekeeper", id);
}

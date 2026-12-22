// Database schema for سيستم الأقصى لتجار الجملة.
// Money is stored as whole piasters (قروش) in integer columns, never as floats.
// 1 ج.م = 100 قرش. The API converts to and from pounds at the edge.

import { relations, sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

/* ───────────── Users & roles ───────────── */

export const roleEnum = pgEnum("role", ["admin", "merchant", "storekeeper"]);

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    role: roleEnum("role").notNull(),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    passwordHash: text("password_hash").notNull(),
    active: boolean("active").notNull().default(true),
    // Bumped on password change / suspension so old sessions stop working.
    sessionVersion: integer("session_version").notNull().default(1),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("users_phone_uq").on(t.phone), index("users_role_idx").on(t.role)],
);

// Extra data that only merchants have.
export const merchantProfiles = pgTable(
  "merchant_profiles",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    shopName: text("shop_name"),
    address: text("address"),
    // Discount in basis points: 3300 = 33%.
    discountBp: integer("discount_bp").notNull().default(0),
    // Optional max amount the merchant may owe (piasters). NULL = no cap.
    creditLimit: bigint("credit_limit", { mode: "number" }),
    notes: text("notes"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("discount_range", sql`${t.discountBp} >= 0 and ${t.discountBp} <= 10000`),
    check("credit_limit_positive", sql`${t.creditLimit} is null or ${t.creditLimit} >= 0`),
  ],
);

/* ───────────── Catalogue ───────────── */

export const categories = pgTable(
  "categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("categories_name_uq").on(t.name)],
);

export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    size: text("size"),
    imageUrl: text("image_url"),
    // Prices in piasters, before any merchant discount.
    piecePrice: bigint("piece_price", { mode: "number" }).notNull(),
    packPrice: bigint("pack_price", { mode: "number" }).notNull(),
    cartonPrice: bigint("carton_price", { mode: "number" }).notNull(),
    piecesPerPack: integer("pieces_per_pack").notNull(),
    packsPerCarton: integer("packs_per_carton").notNull(),
    // Minimum order, counted in packs.
    minPacks: integer("min_packs").notNull().default(1),
    // Optional: the most a merchant may order of this product in one order, counted in packs.
    maxPacks: integer("max_packs"),
    visible: boolean("visible").notNull().default(true),
    // Shown to merchants as "out of stock" and can't be ordered.
    outOfStock: boolean("out_of_stock").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("products_category_idx").on(t.categoryId),
    check("prices_positive", sql`${t.piecePrice} >= 0 and ${t.packPrice} >= 0 and ${t.cartonPrice} >= 0`),
    check("units_positive", sql`${t.piecesPerPack} > 0 and ${t.packsPerCarton} > 0 and ${t.minPacks} > 0`),
  ],
);

// Special per-product discount for one merchant (overrides the merchant's normal %).
export const merchantProductDiscounts = pgTable(
  "merchant_product_discounts",
  {
    merchantId: uuid("merchant_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    discountBp: integer("discount_bp").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.merchantId, t.productId] }),
    check("special_discount_range", sql`${t.discountBp} >= 0 and ${t.discountBp} <= 10000`),
  ],
);

/* ───────────── Orders ───────────── */

export const orderStatusEnum = pgEnum("order_status", ["new", "preparing", "prepared", "cancelled"]);
export const unitEnum = pgEnum("unit", ["piece", "pack", "carton"]);

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Human-friendly number shown to everyone (#1031).
    number: integer("number").generatedAlwaysAsIdentity({ startWith: 1001 }).notNull(),
    merchantId: uuid("merchant_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    status: orderStatusEnum("status").notNull().default("new"),
    notes: text("notes"),
    // Estimated total at ordering time (piasters). Final total is set after preparation.
    estimatedTotal: bigint("estimated_total", { mode: "number" }).notNull(),
    finalTotal: bigint("final_total", { mode: "number" }),
    // Set when the admin corrects a prepared order. finalTotal is already after this discount.
    extraDiscount: bigint("extra_discount", { mode: "number" }).notNull().default(0),
    correctionReason: text("correction_reason"),
    correctedAt: timestamp("corrected_at", { withTimezone: true }),
    preparedBy: uuid("prepared_by").references(() => users.id, { onDelete: "set null" }),
    preparingStartedAt: timestamp("preparing_started_at", { withTimezone: true }),
    preparedAt: timestamp("prepared_at", { withTimezone: true }),
    invoiceImageUrl: text("invoice_image_url"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelledBy: uuid("cancelled_by").references(() => users.id, { onDelete: "set null" }),
    cancelReason: text("cancel_reason"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("orders_number_uq").on(t.number),
    index("orders_merchant_idx").on(t.merchantId),
    index("orders_status_idx").on(t.status),
  ],
);

// Each line keeps a snapshot of the price & discount used, so later product edits never change old orders.
export const orderLines = pgTable(
  "order_lines",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    productName: text("product_name").notNull(),
    unit: unitEnum("unit").notNull(),
    qtyOrdered: integer("qty_ordered").notNull(),
    // What the storekeeper actually prepared (NULL until prepared).
    qtyPrepared: integer("qty_prepared"),
    unitPrice: bigint("unit_price", { mode: "number" }).notNull(),
    discountBp: integer("discount_bp").notNull(),
  },
  (t) => [
    index("order_lines_order_idx").on(t.orderId),
    check("qty_ordered_positive", sql`${t.qtyOrdered} > 0`),
    check("qty_prepared_valid", sql`${t.qtyPrepared} is null or (${t.qtyPrepared} >= 0 and ${t.qtyPrepared} <= ${t.qtyOrdered})`),
  ],
);

/* ───────────── Payments ───────────── */

export const paymentMethodEnum = pgEnum("payment_method", ["instapay", "wallet", "cash", "other"]);
export const paymentStatusEnum = pgEnum("payment_status", ["pending", "approved", "rejected"]);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    merchantId: uuid("merchant_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    amount: bigint("amount", { mode: "number" }).notNull(),
    method: paymentMethodEnum("method").notNull(),
    reference: text("reference"),
    receiptImageUrl: text("receipt_image_url"),
    // What the AI read from the receipt (amount, ref, date), for the admin to compare.
    aiExtract: jsonb("ai_extract"),
    status: paymentStatusEnum("status").notNull().default("pending"),
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    rejectReason: text("reject_reason"),
    // Set when the admin records a payment directly (e.g. cash).
    recordedBy: uuid("recorded_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("payments_merchant_idx").on(t.merchantId),
    index("payments_status_idx").on(t.status),
    index("payments_reference_idx").on(t.reference),
    check("amount_positive", sql`${t.amount} > 0`),
  ],
);

/* ───────────── Uploaded images (receipts, prepared invoices) ───────────── */

// Images are kept in the database for now (compressed on the phone to ~300 KB),
// so they work the same locally and on Neon with no extra storage service.
export const uploadKindEnum = pgEnum("upload_kind", ["receipt", "invoice", "product"]);

export const uploads = pgTable(
  "uploads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: uploadKindEnum("kind").notNull(),
    mime: text("mime").notNull(),
    size: integer("size").notNull(),
    data: text("data").notNull(), // base64
    createdAt: createdAt(),
  },
  (t) => [index("uploads_owner_idx").on(t.ownerId)],
);

/* ───────────── Notifications, settings, audit ───────────── */

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    body: text("body").notNull(),
    link: text("link"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.createdAt)],
);

// Phones and browsers that asked for notifications while the site is closed (Web Push).
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("push_user_endpoint_uq").on(t.userId, t.endpoint)],
);

// Simple key/value company settings (company name, InstaPay number, wallet number...).
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: updatedAt(),
});

// Wrong-password counter per phone + IP. In the database so every server instance sees it.
export const loginAttempts = pgTable("login_attempts", {
  key: text("key").primaryKey(),
  fails: integer("fails").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

// Who changed what. Every admin write goes here.
export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    details: jsonb("details"),
    createdAt: createdAt(),
  },
  (t) => [index("audit_entity_idx").on(t.entity, t.entityId), index("audit_created_idx").on(t.createdAt)],
);

/* ───────────── Relations (for typed joins) ───────────── */

export const usersRelations = relations(users, ({ one, many }) => ({
  merchant: one(merchantProfiles, { fields: [users.id], references: [merchantProfiles.userId] }),
  specialDiscounts: many(merchantProductDiscounts),
}));

export const merchantProfilesRelations = relations(merchantProfiles, ({ one }) => ({
  user: one(users, { fields: [merchantProfiles.userId], references: [users.id] }),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  products: many(products),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  category: one(categories, { fields: [products.categoryId], references: [categories.id] }),
  specialDiscounts: many(merchantProductDiscounts),
}));

export const merchantProductDiscountsRelations = relations(merchantProductDiscounts, ({ one }) => ({
  merchant: one(users, { fields: [merchantProductDiscounts.merchantId], references: [users.id] }),
  product: one(products, { fields: [merchantProductDiscounts.productId], references: [products.id] }),
}));

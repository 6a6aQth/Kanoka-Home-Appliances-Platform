import { relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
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

export const userRoleEnum = pgEnum("user_role", ["customer", "admin"]);

export const orderStatusEnum = pgEnum("order_status", [
  "order_pending",
  "submitted",
  "deposit_paid",
  "awaiting_preparation",
  "warehouse_awaiting_shipping",
  "estimated_arrival",
  "customs_clearance",
  "awaiting_balance",
  "review_pop",
  "awaiting_collection",
  "ready_for_collection",
  "collected",
  "payment_failed",
  "review",
]);

// payment_kind enum is no longer used on the payments table.
// Kept here only for the Drizzle migrations that referenced it;
// it will be dropped in the next migration if no other code uses it.

export const orderStatusEventSourceEnum = pgEnum("order_status_event_source", ["system", "admin", "payment", "customer"]);

export const balanceProofStatusEnum = pgEnum("balance_proof_status", ["pending", "approved", "declined"]);

export const stockStatusEnum = pgEnum("stock_status", ["In Stock", "Low Stock", "Pre-Order", "Out of Stock"]);

export type SpecEntry = { label: string; value: string };

/**
 * `users` not `user` — USER is a reserved Postgres word.
 * `district` is not in the SDD v1.1 ERD; required by 2.4 / 4.6 (signup + checkout).
 * `password_hash` is only set on the single admin row (password-only /dashboard login).
 */
export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull().unique(),
    name: text("name").notNull(),
    authProvider: text("auth_provider").notNull(),
    role: userRoleEnum("role").notNull().default("customer"),
    district: text("district"),
    passwordHash: text("password_hash"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("users_single_admin")
      .on(table.role)
      .where(sql`${table.role} = 'admin'`),
  ]
);

/** Open-ended showroom grouping. Seeded with Home Appliances and Office; admin can add more. */
export const catalogueTypes = pgTable("catalogue_type", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const categories = pgTable("category", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  typeId: uuid("type_id")
    .notNull()
    .references(() => catalogueTypes.id),
});

/** Catalogue brands. Products reference this row; the name is not copied onto the product. */
export const brands = pgTable("brand", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  logoUrl: text("logo_url"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** A brand can belong to more than one catalogue type. Dell can be Home Appliances and Office. */
export const brandCatalogueTypes = pgTable(
  "brand_catalogue_type",
  {
    brandId: uuid("brand_id")
      .notNull()
      .references(() => brands.id, { onDelete: "cascade" }),
    typeId: uuid("type_id")
      .notNull()
      .references(() => catalogueTypes.id),
  },
  (table) => [primaryKey({ columns: [table.brandId, table.typeId] })]
);

export const products = pgTable(
  "product",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /**
     * New rows use `KNK` + a 5-digit sequence (`product_sku_seq`).
     * Seeded catalogue SKUs stay `KNK-P##` and are passed explicitly so they do not consume the sequence.
     */
    sku: text("sku")
      .notNull()
      .unique()
      .default(sql`'KNK' || lpad(nextval('product_sku_seq')::text, 5, '0')`),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    typeId: uuid("type_id")
      .notNull()
      .references(() => catalogueTypes.id),
    brandId: uuid("brand_id")
      .notNull()
      .references(() => brands.id),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id),
    priceMwk: integer("price_mwk").notNull(),
    stockCount: integer("stock_count").notNull().default(0),
    isPreorder: boolean("is_preorder").notNull().default(false),
    stockStatus: stockStatusEnum("stock_status").notNull(),
    description: text("description").notNull(),
    specs: jsonb("specs").$type<SpecEntry[]>().notNull(),
    highlights: text("highlights").array().notNull(),
    icon: text("icon").notNull(),
    featured: boolean("featured").notNull().default(false),
    newArrival: boolean("new_arrival").notNull().default(false),
    /** Cover photo on Vercel Blob. First entry of imageUrls. */
    imageUrl: text("image_url"),
    imageUrls: text("image_urls").array().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  }
);

export const bundles = pgTable("bundle", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  tagline: text("tagline").notNull(),
  icon: text("icon").notNull(),
  bundlePriceMwk: integer("bundle_price_mwk").notNull(),
  audience: text("audience").notNull(),
  /** Bundle photo on Vercel Blob. */
  imageUrl: text("image_url"),
});

export const bundleItems = pgTable(
  "bundle_item",
  {
    bundleId: uuid("bundle_id")
      .notNull()
      .references(() => bundles.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
  },
  (table) => [primaryKey({ columns: [table.bundleId, table.productId] })]
);

export const deliveryStations = pgTable(
  "delivery_station",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    district: text("district").notNull().unique(),
    address: text("address").notNull(),
    mapsUrl: text("maps_url").notNull(),
    phone: text("phone").notNull(),
  },
  (table) => [
    check(
      "delivery_station_district_four",
      sql`${table.district} in ('Lilongwe', 'Blantyre', 'Mzuzu', 'Mangochi')`
    ),
  ]
);

/** `orders` not `order` — ORDER is a reserved Postgres word. */
export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderNumber: text("order_number")
      .notNull()
      .unique()
      .default(sql`'KA' || lpad(nextval('order_number_seq')::text, 5, '0')`),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    status: orderStatusEnum("status").notNull().default("order_pending"),
    totalMwk: integer("total_mwk").notNull(),
    depositMwk: integer("deposit_mwk").notNull(),
    balanceMwk: integer("balance_mwk").notNull(),
    district: text("district").notNull(),
    deliveryStationId: uuid("delivery_station_id")
      .notNull()
      .references(() => deliveryStations.id),
    shippedAt: timestamp("shipped_at", { withTimezone: true }),
    estimatedReadyAt: timestamp("estimated_ready_at", { withTimezone: true }),
    collectionImageUrl: text("collection_image_url"),
    /** Set when a proof of payment is declined and the file is removed. Cleared on the next upload. */
    popDeclineNote: text("pop_decline_note"),
    /** When the customer's deposit payment window closes. Set when a charge is started. */
    paymentExpiresAt: timestamp("payment_expires_at", { withTimezone: true }),
    /** Stamped in one transaction with deposit_paid stage transition. */
    depositPaidAt: timestamp("deposit_paid_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [check("orders_order_number_ka", sql`${table.orderNumber} ~ '^KA[0-9]{5}$'`)]
);

export const orderStatusEvents = pgTable("order_status_event", {
  id: uuid("id").primaryKey().defaultRandom(),
  orderId: uuid("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  status: orderStatusEnum("status").notNull(),
  message: text("message"),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  source: orderStatusEventSourceEnum("source").notNull(),
});

/** Customer proof that `balance_mwk` was paid. Latest row is the one admin reviews. */
export const balanceProofs = pgTable("balance_proof", {
  id: uuid("id").primaryKey().defaultRandom(),
  orderId: uuid("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  imageUrl: text("image_url").notNull(),
  status: balanceProofStatusEnum("status").notNull().default("pending"),
  note: text("note"),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const orderItems = pgTable(
  "order_item",
  {
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    quantity: integer("quantity").notNull(),
    unitPriceMwk: integer("unit_price_mwk").notNull(),
  },
  (table) => [primaryKey({ columns: [table.orderId, table.productId] })]
);

/**
 * One row per order (1:1). PK is the charge ID generated by the server
 * (e.g. `airtel-7k3q92xd4m`, `tnm-4h8wn2tq6c`, `bank-9d2fm5xr8b`).
 * Resuming the same payable is excluded initially; failed/expired retries create a new order.
 */
export const payments = pgTable(
  "payment",
  {
    id: text("id").primaryKey(),                     // charge ID, e.g. airtel-7k3q92xd4m
    orderId: uuid("order_id")
      .notNull()
      .unique()
      .references(() => orders.id),
    orderNumber: text("order_number").notNull(),       // copied for support search
    customerName: text("customer_name"),              // copied for support search
    method: text("method").notNull(),                 // airtel_money | tnm_mpamba | bank_transfer
    mobile: text("mobile"),                           // normalised (mobile money only)
    amount: integer("amount").notNull(),              // snapshot of orders.deposit_mwk when started
    status: text("status")
      .notNull()
      .default("pending"),                            // pending | expired | success | failed | review
    ids: jsonb("ids"),                               // { ref, trace, receipt }
    bankDetails: jsonb("bank_details"),              // { ours: { bank, name, number }, payer?: { bank, name, number } }
    feeMwk: integer("fee_mwk"),                      // transaction_charges.amount when Paychangu reports it
    note: text("note"),                              // last problem in plain words (staff only)
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    finalizedAt: timestamp("finalized_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("payments_open_idx")
      .on(table.status, table.createdAt)
      .where(sql`${table.status} IN ('pending', 'expired')`),
  ]
);

export const paymentStatusEvents = pgTable("payment_status_event", {
  id: uuid("id").primaryKey().defaultRandom(),
  paymentId: text("payment_id")
    .notNull()
    .references(() => payments.id, { onDelete: "cascade" }),
  orderId: uuid("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  previousStatus: text("previous_status"),
  newStatus: text("new_status").notNull(),
  source: text("source").notNull(), // system | payment | admin
  changedByUserId: uuid("changed_by_user_id").references(() => users.id, { onDelete: "set null" }),
  changedByName: text("changed_by_name"),
  note: text("note"),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
});

export const wishlistItems = pgTable(
  "wishlist_item",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.userId, table.productId] })]
);

/**
 * Not in SDD v1.1 ERD. One row is either a product line or a whole Smart Bundle.
 * 5.0 explodes bundle rows into ORDER_ITEM snapshots.
 */
export const cartItems = pgTable(
  "cart_item",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    productId: uuid("product_id").references(() => products.id, { onDelete: "restrict" }),
    quantity: integer("quantity").notNull(),
    unitPriceMwk: integer("unit_price_mwk").notNull(),
    bundleId: uuid("bundle_id").references(() => bundles.id, { onDelete: "cascade" }),
  },
  (table) => [
    uniqueIndex("cart_item_user_product")
      .on(table.userId, table.productId)
      .where(sql`${table.productId} is not null`),
    uniqueIndex("cart_item_user_bundle")
      .on(table.userId, table.bundleId)
      .where(sql`${table.bundleId} is not null`),
    check(
      "cart_item_product_xor_bundle",
      sql`(${table.productId} is null) <> (${table.bundleId} is null)`
    ),
  ]
);

export const reviews = pgTable(
  "review",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    orderId: uuid("order_id").references(() => orders.id),
    rating: integer("rating").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    district: text("district").notNull(),
    verifiedPurchase: boolean("verified_purchase").notNull().default(false),
    blocked: boolean("blocked").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("review_user_product").on(table.userId, table.productId)]
);

export const warrantyRegistrations = pgTable(
  "warranty_registration",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id),
    productId: uuid("product_id").references(() => products.id),
    serialNumber: text("serial_number").notNull(),
    deliveryDate: date("delivery_date").notNull(),
    registeredAt: timestamp("registered_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("warranty_order_serial").on(table.orderId, table.serialNumber)]
);

export const usersRelations = relations(users, ({ many }) => ({
  orders: many(orders),
  wishlistItems: many(wishlistItems),
  cartItems: many(cartItems),
  reviews: many(reviews),
  warrantyRegistrations: many(warrantyRegistrations),
}));

export const catalogueTypesRelations = relations(catalogueTypes, ({ many }) => ({
  categories: many(categories),
  brandLinks: many(brandCatalogueTypes),
  products: many(products),
}));

export const categoriesRelations = relations(categories, ({ one, many }) => ({
  type: one(catalogueTypes, { fields: [categories.typeId], references: [catalogueTypes.id] }),
  products: many(products),
}));

export const brandsRelations = relations(brands, ({ many }) => ({
  types: many(brandCatalogueTypes),
  products: many(products),
}));

export const brandCatalogueTypesRelations = relations(brandCatalogueTypes, ({ one }) => ({
  brand: one(brands, { fields: [brandCatalogueTypes.brandId], references: [brands.id] }),
  type: one(catalogueTypes, { fields: [brandCatalogueTypes.typeId], references: [catalogueTypes.id] }),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  type: one(catalogueTypes, { fields: [products.typeId], references: [catalogueTypes.id] }),
  brand: one(brands, { fields: [products.brandId], references: [brands.id] }),
  category: one(categories, { fields: [products.categoryId], references: [categories.id] }),
  orderItems: many(orderItems),
  wishlistItems: many(wishlistItems),
  cartItems: many(cartItems),
  reviews: many(reviews),
  bundleItems: many(bundleItems),
}));

export const bundlesRelations = relations(bundles, ({ many }) => ({
  items: many(bundleItems),
  cartItems: many(cartItems),
}));

export const bundleItemsRelations = relations(bundleItems, ({ one }) => ({
  bundle: one(bundles, { fields: [bundleItems.bundleId], references: [bundles.id] }),
  product: one(products, { fields: [bundleItems.productId], references: [products.id] }),
}));

export const deliveryStationsRelations = relations(deliveryStations, ({ many }) => ({
  orders: many(orders),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  user: one(users, { fields: [orders.userId], references: [users.id] }),
  deliveryStation: one(deliveryStations, {
    fields: [orders.deliveryStationId],
    references: [deliveryStations.id],
  }),
  items: many(orderItems),
  payments: many(payments),
  statusEvents: many(orderStatusEvents),
  balanceProofs: many(balanceProofs),
  warrantyRegistrations: many(warrantyRegistrations),
}));

export const orderStatusEventsRelations = relations(orderStatusEvents, ({ one }) => ({
  order: one(orders, { fields: [orderStatusEvents.orderId], references: [orders.id] }),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, { fields: [orderItems.orderId], references: [orders.id] }),
  product: one(products, { fields: [orderItems.productId], references: [products.id] }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  order: one(orders, { fields: [payments.orderId], references: [orders.id] }),
}));

export const balanceProofsRelations = relations(balanceProofs, ({ one }) => ({
  order: one(orders, { fields: [balanceProofs.orderId], references: [orders.id] }),
}));

export const wishlistItemsRelations = relations(wishlistItems, ({ one }) => ({
  user: one(users, { fields: [wishlistItems.userId], references: [users.id] }),
  product: one(products, { fields: [wishlistItems.productId], references: [products.id] }),
}));

export const cartItemsRelations = relations(cartItems, ({ one }) => ({
  user: one(users, { fields: [cartItems.userId], references: [users.id] }),
  product: one(products, { fields: [cartItems.productId], references: [products.id] }),
  bundle: one(bundles, { fields: [cartItems.bundleId], references: [bundles.id] }),
}));

export const reviewsRelations = relations(reviews, ({ one }) => ({
  user: one(users, { fields: [reviews.userId], references: [users.id] }),
  product: one(products, { fields: [reviews.productId], references: [products.id] }),
  order: one(orders, { fields: [reviews.orderId], references: [orders.id] }),
}));

export const warrantyRegistrationsRelations = relations(warrantyRegistrations, ({ one }) => ({
  user: one(users, { fields: [warrantyRegistrations.userId], references: [users.id] }),
  order: one(orders, { fields: [warrantyRegistrations.orderId], references: [orders.id] }),
  product: one(products, { fields: [warrantyRegistrations.productId], references: [products.id] }),
}));

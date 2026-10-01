import { relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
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
  "submitted",
  "deposit_paid",
  "awaiting_preparation",
  "warehouse_awaiting_shipping",
  "estimated_arrival",
  "customs_clearance",
  "awaiting_balance",
  "ready_for_collection",
  "payment_failed",
]);

export const paymentKindEnum = pgEnum("payment_kind", ["deposit", "balance"]);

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

export const categories = pgTable("category", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
});

/** Catalogue brands admin can assign to a SKU. Product still stores the name as text. */
export const brands = pgTable("brand", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  logoUrl: text("logo_url"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const products = pgTable(
  "product",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sku: text("sku").notNull().unique(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    brand: text("brand").notNull(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id),
    subCategory: text("sub_category").notNull(),
    priceMwk: integer("price_mwk").notNull(),
    compareAtPriceMwk: integer("compare_at_price_mwk"),
    stockCount: integer("stock_count").notNull().default(0),
    isPreorder: boolean("is_preorder").notNull().default(false),
    stockStatus: stockStatusEnum("stock_status").notNull(),
    warrantyDays: integer("warranty_days").notNull(),
    description: text("description").notNull(),
    specs: jsonb("specs").$type<SpecEntry[]>().notNull(),
    highlights: text("highlights").array().notNull(),
    icon: text("icon").notNull(),
    featured: boolean("featured").notNull().default(false),
    newArrival: boolean("new_arrival").notNull().default(false),
    /** Not in SDD ERD; required to attach Vercel Blob URLs (F2 / A.5 `/api/upload`). Cover is the first entry. */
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

export const deliveryStations = pgTable("delivery_station", {
  id: uuid("id").primaryKey().defaultRandom(),
  district: text("district").notNull().unique(),
  address: text("address").notNull(),
  leadTime: text("lead_time").notNull(),
  phone: text("phone").notNull(),
});

/** `orders` not `order` — ORDER is a reserved Postgres word. */
export const orders = pgTable("orders", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  status: orderStatusEnum("status").notNull().default("submitted"),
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

export const payments = pgTable("payment", {
  id: uuid("id").primaryKey().defaultRandom(),
  orderId: uuid("order_id")
    .notNull()
    .references(() => orders.id),
  kind: paymentKindEnum("kind").notNull(),
  paychanguRef: text("paychangu_ref").notNull().unique(),
  status: text("status").notNull(),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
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

export const categoriesRelations = relations(categories, ({ many }) => ({
  products: many(products),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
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
  warrantyRegistrations: many(warrantyRegistrations),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, { fields: [orderItems.orderId], references: [orders.id] }),
  product: one(products, { fields: [orderItems.productId], references: [products.id] }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  order: one(orders, { fields: [payments.orderId], references: [orders.id] }),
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

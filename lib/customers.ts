import { asc, desc, eq } from "drizzle-orm";
import { createDb } from "@/lib/db";
import { orders, products, reviews, users, warrantyRegistrations } from "@/lib/db/schema";
import type { OrderStatus } from "@/lib/order-types";
import { isUuid } from "@/lib/uuid";

export class CustomerError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "CustomerError";
  }
}

export type CustomerListRow = {
  id: string;
  name: string;
  email: string;
  district: string | null;
  createdAt: string;
};

export type CustomerOrderRow = {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  totalMwk: number;
  district: string;
  createdAt: string;
};

export type CustomerWarrantyRow = {
  id: string;
  orderNumber: string;
  serialNumber: string;
  deliveryDate: string;
  registeredAt: string;
  productName: string | null;
};

export type CustomerReviewRow = {
  id: string;
  productName: string;
  rating: number;
  title: string;
  body: string;
  blocked: boolean;
  createdAt: string;
};

export type CustomerDetail = {
  customer: CustomerListRow;
  orders: CustomerOrderRow[];
  warranties: CustomerWarrantyRow[];
  reviews: CustomerReviewRow[];
};

function asDateString(value: string | Date): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return value.slice(0, 10);
}

export async function listCustomers(): Promise<CustomerListRow[]> {
  const db = createDb();
  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      district: users.district,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.role, "customer"))
    .orderBy(asc(users.name), asc(users.email));

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    district: row.district,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function getCustomerDetail(customerId: string): Promise<CustomerDetail> {
  if (!isUuid(customerId)) throw new CustomerError("Customer not found", 404);

  const db = createDb();
  const [customer] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      district: users.district,
      role: users.role,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, customerId))
    .limit(1);

  if (!customer || customer.role !== "customer") {
    throw new CustomerError("Customer not found", 404);
  }

  const orderRows = await db
    .select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      status: orders.status,
      totalMwk: orders.totalMwk,
      district: orders.district,
      createdAt: orders.createdAt,
    })
    .from(orders)
    .where(eq(orders.userId, customerId))
    .orderBy(desc(orders.createdAt));

  const warrantyRows = await db
    .select({
      id: warrantyRegistrations.id,
      orderNumber: orders.orderNumber,
      serialNumber: warrantyRegistrations.serialNumber,
      deliveryDate: warrantyRegistrations.deliveryDate,
      registeredAt: warrantyRegistrations.registeredAt,
      productName: products.name,
    })
    .from(warrantyRegistrations)
    .innerJoin(orders, eq(warrantyRegistrations.orderId, orders.id))
    .leftJoin(products, eq(warrantyRegistrations.productId, products.id))
    .where(eq(warrantyRegistrations.userId, customerId))
    .orderBy(desc(warrantyRegistrations.registeredAt));

  const reviewRows = await db
    .select({
      id: reviews.id,
      productName: products.name,
      rating: reviews.rating,
      title: reviews.title,
      body: reviews.body,
      blocked: reviews.blocked,
      createdAt: reviews.createdAt,
    })
    .from(reviews)
    .innerJoin(products, eq(reviews.productId, products.id))
    .where(eq(reviews.userId, customerId))
    .orderBy(desc(reviews.createdAt));

  return {
    customer: {
      id: customer.id,
      name: customer.name,
      email: customer.email,
      district: customer.district,
      createdAt: customer.createdAt.toISOString(),
    },
    orders: orderRows.map((row) => ({
      id: row.id,
      orderNumber: row.orderNumber,
      status: row.status,
      totalMwk: row.totalMwk,
      district: row.district,
      createdAt: row.createdAt.toISOString(),
    })),
    warranties: warrantyRows.map((row) => ({
      id: row.id,
      orderNumber: row.orderNumber,
      serialNumber: row.serialNumber,
      deliveryDate: asDateString(row.deliveryDate),
      registeredAt: row.registeredAt.toISOString(),
      productName: row.productName,
    })),
    reviews: reviewRows.map((row) => ({
      id: row.id,
      productName: row.productName,
      rating: row.rating,
      title: row.title,
      body: row.body,
      blocked: row.blocked,
      createdAt: row.createdAt.toISOString(),
    })),
  };
}

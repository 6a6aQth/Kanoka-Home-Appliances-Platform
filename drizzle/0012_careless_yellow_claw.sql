CREATE SEQUENCE IF NOT EXISTS "order_number_seq" START WITH 1;--> statement-breakpoint
CREATE TYPE "public"."order_status_event_source" AS ENUM('system', 'admin', 'payment');--> statement-breakpoint
CREATE TABLE "order_status_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"status" "order_status" NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"source" "order_status_event_source" NOT NULL
);
--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "order_number" text DEFAULT 'KAH' || lpad(nextval('order_number_seq')::text, 5, '0') NOT NULL;--> statement-breakpoint
ALTER TABLE "order_status_event" ADD CONSTRAINT "order_status_event_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_order_number_unique" UNIQUE("order_number");--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_order_number_kah" CHECK ("orders"."order_number" ~ '^KAH[0-9]{5}$');
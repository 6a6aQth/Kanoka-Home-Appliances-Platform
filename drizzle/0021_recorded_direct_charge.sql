DROP TABLE IF EXISTS "payment" CASCADE;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "payment" (
	"id" text PRIMARY KEY NOT NULL,
	"order_id" uuid NOT NULL,
	"order_number" text NOT NULL,
	"customer_name" text,
	"method" text NOT NULL,
	"mobile" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"ids" jsonb,
	"bank_details" jsonb,
	"fee_mwk" integer,
	"note" text,
	"last_verified_at" timestamp with time zone,
	"finalized_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "payment" ADD CONSTRAINT "payment_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payments_open_idx" ON "payment" USING btree ("status","created_at") WHERE "status" IN ('pending', 'expired');--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "payment_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "deposit_paid_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "orders_order_number_kah";--> statement-breakpoint
ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "orders_order_number_ka";--> statement-breakpoint
UPDATE "orders" SET "order_number" = 'KA' || SUBSTRING("order_number" FROM 4) WHERE "order_number" LIKE 'KAH%';--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_order_number_ka" CHECK ("orders"."order_number" ~ '^KA[0-9]{5}$');--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "order_number" SET DEFAULT 'KA' || lpad(nextval('order_number_seq')::text, 5, '0');


CREATE TYPE "public"."payment_kind" AS ENUM('deposit', 'balance');--> statement-breakpoint
ALTER TABLE "payment" DROP CONSTRAINT "payment_order_id_unique";--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "status" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "status" SET DEFAULT 'submitted'::text;--> statement-breakpoint
UPDATE "orders" SET "status" = CASE "status"
  WHEN 'awaiting_payment' THEN 'submitted'
  WHEN 'processing' THEN 'deposit_paid'
  WHEN 'dispatched' THEN 'estimated_arrival'
  WHEN 'delivered' THEN 'ready_for_collection'
  ELSE "status"
END;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "deposit_mwk" integer;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "balance_mwk" integer;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "shipped_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "estimated_ready_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "collection_image_url" text;--> statement-breakpoint
UPDATE "orders" SET
  "deposit_mwk" = CASE
    WHEN "status" IN ('deposit_paid', 'estimated_arrival', 'ready_for_collection') THEN "total_mwk"
    ELSE ROUND("total_mwk" * 0.20)::int
  END,
  "balance_mwk" = CASE
    WHEN "status" IN ('deposit_paid', 'estimated_arrival', 'ready_for_collection') THEN 0
    ELSE "total_mwk" - ROUND("total_mwk" * 0.20)::int
  END;--> statement-breakpoint
UPDATE "orders" SET
  "shipped_at" = "created_at",
  "estimated_ready_at" = "created_at" + interval '3 days'
WHERE "status" IN ('estimated_arrival', 'ready_for_collection');--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "deposit_mwk" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "balance_mwk" SET NOT NULL;--> statement-breakpoint
DROP TYPE "public"."order_status";--> statement-breakpoint
CREATE TYPE "public"."order_status" AS ENUM('submitted', 'deposit_paid', 'awaiting_preparation', 'warehouse_awaiting_shipping', 'estimated_arrival', 'customs_clearance', 'awaiting_balance', 'ready_for_collection', 'payment_failed');--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "status" SET DEFAULT 'submitted'::"public"."order_status";--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "status" SET DATA TYPE "public"."order_status" USING "status"::"public"."order_status";--> statement-breakpoint
ALTER TABLE "payment" ADD COLUMN "kind" "payment_kind";--> statement-breakpoint
UPDATE "payment" SET "kind" = 'deposit' WHERE "kind" IS NULL;--> statement-breakpoint
ALTER TABLE "payment" ALTER COLUMN "kind" SET NOT NULL;
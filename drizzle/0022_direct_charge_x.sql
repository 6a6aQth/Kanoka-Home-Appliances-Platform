ALTER TYPE "public"."order_status" ADD VALUE IF NOT EXISTS 'review';--> statement-breakpoint
-- Keep at most one pre-launch test payment per order before enforcing 1:1
DELETE FROM "payment" p
USING "payment" newer
WHERE p."order_id" = newer."order_id"
  AND (
    p."created_at" < newer."created_at"
    OR (p."created_at" = newer."created_at" AND p."id" < newer."id")
  );--> statement-breakpoint
ALTER TABLE "payment" ADD COLUMN IF NOT EXISTS "amount" integer;--> statement-breakpoint
UPDATE "payment" p
SET "amount" = o."deposit_mwk"
FROM "orders" o
WHERE p."order_id" = o."id" AND p."amount" IS NULL;--> statement-breakpoint
DELETE FROM "payment" WHERE "amount" IS NULL;--> statement-breakpoint
ALTER TABLE "payment" ALTER COLUMN "amount" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "payment" DROP CONSTRAINT IF EXISTS "payment_order_id_unique";--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_order_id_unique" UNIQUE ("order_id");--> statement-breakpoint
-- Migrate any flat bank_details into { ours, payer }
UPDATE "payment"
SET "bank_details" = jsonb_strip_nulls(
  jsonb_build_object(
    'ours', jsonb_build_object(
      'bank', "bank_details"->>'bank',
      'name', "bank_details"->>'name',
      'number', "bank_details"->>'number'
    ),
    'payer', CASE
      WHEN "bank_details"->>'payer_bank' IS NOT NULL
        OR "bank_details"->>'payer_account_name' IS NOT NULL
        OR "bank_details"->>'payer_account_number' IS NOT NULL
      THEN jsonb_build_object(
        'bank', "bank_details"->>'payer_bank',
        'name', "bank_details"->>'payer_account_name',
        'number', "bank_details"->>'payer_account_number'
      )
      ELSE NULL
    END
  )
)
WHERE "bank_details" IS NOT NULL
  AND NOT ("bank_details" ? 'ours')
  AND ("bank_details" ? 'bank' OR "bank_details" ? 'number');

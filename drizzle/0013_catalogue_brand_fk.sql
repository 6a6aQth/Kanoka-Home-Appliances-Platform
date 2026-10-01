CREATE SEQUENCE IF NOT EXISTS "product_sku_seq" START WITH 1;--> statement-breakpoint
INSERT INTO "brand" ("name")
SELECT DISTINCT ON (lower(btrim("brand"))) btrim("brand")
FROM "product"
WHERE btrim("brand") <> ''
  AND NOT EXISTS (
    SELECT 1 FROM "brand" b WHERE lower(b."name") = lower(btrim("product"."brand"))
  )
ORDER BY lower(btrim("brand")), btrim("brand");--> statement-breakpoint
ALTER TABLE "product" ADD COLUMN "brand_id" uuid;--> statement-breakpoint
UPDATE "product" AS p
SET "brand_id" = (
  SELECT b."id" FROM "brand" b
  WHERE lower(b."name") = lower(btrim(p."brand"))
  ORDER BY (b."name" = btrim(p."brand")) DESC, b."created_at"
  LIMIT 1
);--> statement-breakpoint
ALTER TABLE "product" ALTER COLUMN "brand_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "product" ADD CONSTRAINT "product_brand_id_brand_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brand"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product" DROP COLUMN "brand";--> statement-breakpoint
ALTER TABLE "product" DROP COLUMN "sub_category";--> statement-breakpoint
ALTER TABLE "product" DROP COLUMN "compare_at_price_mwk";--> statement-breakpoint
ALTER TABLE "product" DROP COLUMN "warranty_days";--> statement-breakpoint
ALTER TABLE "product" ALTER COLUMN "sku" SET DEFAULT 'KNK' || lpad(nextval('product_sku_seq')::text, 5, '0');

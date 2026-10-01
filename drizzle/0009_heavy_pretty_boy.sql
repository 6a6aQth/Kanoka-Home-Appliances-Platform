CREATE TABLE "brand" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "brand_name_unique" UNIQUE("name")
);
--> statement-breakpoint
ALTER TABLE "warranty_registration" ADD COLUMN "product_id" uuid;--> statement-breakpoint
ALTER TABLE "warranty_registration" ADD CONSTRAINT "warranty_registration_product_id_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."product"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
INSERT INTO "brand" ("name") VALUES
  ('Bennett Read'),
  ('Defy'),
  ('Hisense'),
  ('LG'),
  ('Midea'),
  ('Samsung')
ON CONFLICT ("name") DO NOTHING;--> statement-breakpoint
INSERT INTO "brand" ("name")
SELECT DISTINCT "brand" FROM "product"
ON CONFLICT ("name") DO NOTHING;
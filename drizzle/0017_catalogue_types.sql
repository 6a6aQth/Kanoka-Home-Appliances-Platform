CREATE TABLE "catalogue_type" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalogue_type_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
INSERT INTO "catalogue_type" ("name", "slug") VALUES
	('Home Appliances', 'home_appliance'),
	('Office', 'office');
--> statement-breakpoint
ALTER TABLE "brand" ADD COLUMN "type_id" uuid;--> statement-breakpoint
ALTER TABLE "category" ADD COLUMN "type_id" uuid;--> statement-breakpoint
ALTER TABLE "product" ADD COLUMN "type_id" uuid;--> statement-breakpoint
UPDATE "brand" SET "type_id" = (SELECT "id" FROM "catalogue_type" WHERE "slug" = 'home_appliance');--> statement-breakpoint
UPDATE "category" SET "type_id" = (SELECT "id" FROM "catalogue_type" WHERE "slug" = 'home_appliance');--> statement-breakpoint
UPDATE "product" SET "type_id" = (SELECT "id" FROM "catalogue_type" WHERE "slug" = 'home_appliance');--> statement-breakpoint
ALTER TABLE "brand" ALTER COLUMN "type_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "category" ALTER COLUMN "type_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "product" ALTER COLUMN "type_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "brand" ADD CONSTRAINT "brand_type_id_catalogue_type_id_fk" FOREIGN KEY ("type_id") REFERENCES "public"."catalogue_type"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "category" ADD CONSTRAINT "category_type_id_catalogue_type_id_fk" FOREIGN KEY ("type_id") REFERENCES "public"."catalogue_type"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product" ADD CONSTRAINT "product_type_id_catalogue_type_id_fk" FOREIGN KEY ("type_id") REFERENCES "public"."catalogue_type"("id") ON DELETE no action ON UPDATE no action;

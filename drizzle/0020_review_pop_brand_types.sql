ALTER TYPE "public"."order_status" ADD VALUE 'review_pop';--> statement-breakpoint
ALTER TYPE "public"."order_status" ADD VALUE 'awaiting_collection';--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "pop_decline_note" text;--> statement-breakpoint
CREATE TABLE "brand_catalogue_type" (
	"brand_id" uuid NOT NULL,
	"type_id" uuid NOT NULL,
	CONSTRAINT "brand_catalogue_type_brand_id_type_id_pk" PRIMARY KEY("brand_id","type_id")
);--> statement-breakpoint
ALTER TABLE "brand_catalogue_type" ADD CONSTRAINT "brand_catalogue_type_brand_id_brand_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brand"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brand_catalogue_type" ADD CONSTRAINT "brand_catalogue_type_type_id_catalogue_type_id_fk" FOREIGN KEY ("type_id") REFERENCES "public"."catalogue_type"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
INSERT INTO "brand_catalogue_type" ("brand_id", "type_id")
SELECT "id", "type_id" FROM "brand";--> statement-breakpoint
ALTER TABLE "brand" DROP CONSTRAINT "brand_type_id_catalogue_type_id_fk";--> statement-breakpoint
ALTER TABLE "brand" DROP COLUMN "type_id";

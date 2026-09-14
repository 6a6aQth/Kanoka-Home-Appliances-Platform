DELETE FROM "cart_item";--> statement-breakpoint
ALTER TABLE "cart_item" DROP CONSTRAINT "cart_item_bundle_id_bundle_id_fk";
--> statement-breakpoint
ALTER TABLE "cart_item" DROP CONSTRAINT "cart_item_user_id_product_id_pk";--> statement-breakpoint
ALTER TABLE "cart_item" ALTER COLUMN "product_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "cart_item" ADD COLUMN "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "cart_item" ADD CONSTRAINT "cart_item_bundle_id_bundle_id_fk" FOREIGN KEY ("bundle_id") REFERENCES "public"."bundle"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cart_item_user_product" ON "cart_item" USING btree ("user_id","product_id") WHERE "cart_item"."product_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "cart_item_user_bundle" ON "cart_item" USING btree ("user_id","bundle_id") WHERE "cart_item"."bundle_id" is not null;--> statement-breakpoint
ALTER TABLE "cart_item" ADD CONSTRAINT "cart_item_product_xor_bundle" CHECK (("cart_item"."product_id" is null) <> ("cart_item"."bundle_id" is null));

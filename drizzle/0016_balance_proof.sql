CREATE TYPE "public"."balance_proof_status" AS ENUM('pending', 'approved', 'declined');--> statement-breakpoint
CREATE TABLE "balance_proof" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"image_url" text NOT NULL,
	"status" "balance_proof_status" DEFAULT 'pending' NOT NULL,
	"note" text,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "order_status_event" ADD COLUMN "message" text;--> statement-breakpoint
ALTER TABLE "balance_proof" ADD CONSTRAINT "balance_proof_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;
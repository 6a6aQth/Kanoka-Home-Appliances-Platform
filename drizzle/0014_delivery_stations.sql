ALTER TABLE "delivery_station" ADD COLUMN "maps_url" text;--> statement-breakpoint
UPDATE "users" SET "district" = NULL WHERE "district" = 'Zomba';--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "orders" o
    JOIN "delivery_station" s ON s."id" = o."delivery_station_id"
    WHERE s."district" = 'Zomba'
  ) THEN
    RAISE EXCEPTION 'Cannot delete the Zomba station while orders still reference it';
  END IF;
END $$;--> statement-breakpoint
DELETE FROM "delivery_station" WHERE "district" = 'Zomba';--> statement-breakpoint
UPDATE "delivery_station"
SET "address" = 'Grand Business Park',
    "maps_url" = 'https://www.google.com/maps/search/?api=1&query=Grand+Business+Park+Lilongwe+Malawi'
WHERE "district" = 'Lilongwe';--> statement-breakpoint
UPDATE "delivery_station"
SET "address" = 'Clock Tower Mall',
    "maps_url" = 'https://www.google.com/maps/search/?api=1&query=Clock+Tower+Mall+Blantyre+Malawi'
WHERE "district" = 'Blantyre';--> statement-breakpoint
UPDATE "delivery_station"
SET "address" = 'Clock Tower Mall',
    "maps_url" = 'https://www.google.com/maps/search/?api=1&query=Clock+Tower+Mall+Mzuzu+Malawi'
WHERE "district" = 'Mzuzu';--> statement-breakpoint
UPDATE "delivery_station"
SET "address" = 'Bus Station',
    "maps_url" = 'https://www.google.com/maps/search/?api=1&query=Mangochi+Bus+Station+Malawi'
WHERE "district" = 'Mangochi';--> statement-breakpoint
ALTER TABLE "delivery_station" ALTER COLUMN "maps_url" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "delivery_station" DROP COLUMN "lead_time";--> statement-breakpoint
ALTER TABLE "delivery_station" ADD CONSTRAINT "delivery_station_district_four" CHECK ("delivery_station"."district" in ('Lilongwe', 'Blantyre', 'Mzuzu', 'Mangochi'));

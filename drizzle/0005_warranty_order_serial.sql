CREATE UNIQUE INDEX "warranty_order_serial" ON "warranty_registration" USING btree ("order_id","serial_number");

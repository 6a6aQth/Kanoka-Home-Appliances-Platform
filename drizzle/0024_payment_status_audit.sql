ALTER TABLE orders ALTER COLUMN status SET DEFAULT 'order_pending';

CREATE TABLE IF NOT EXISTS payment_status_event (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  payment_id text NOT NULL REFERENCES payment(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  previous_status text,
  new_status text NOT NULL,
  source text NOT NULL,
  changed_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  changed_by_name text,
  note text,
  occurred_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS payment_status_event_order_idx ON payment_status_event (order_id, occurred_at DESC);

-- Move unpaid / failed / submitted orders (and any orders mistakenly advanced without a successful deposit payment) to order_pending
UPDATE orders
SET status = 'order_pending'
WHERE status IN ('submitted', 'payment_failed')
   OR (
     status NOT IN ('order_pending', 'review')
     AND NOT EXISTS (
       SELECT 1 FROM payment p WHERE p.order_id = orders.id AND p.status = 'success'
     )
   );

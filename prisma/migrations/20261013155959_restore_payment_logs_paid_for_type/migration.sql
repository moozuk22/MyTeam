-- "payment_logs"."paid_for" was changed from TEXT to TIMESTAMPTZ outside the migrations.
-- 20261013160000_store_payment_amounts compares it with a TIMESTAMPTZ column.
-- The change runs only when the column is still TEXT. On a database where it is
-- already TIMESTAMPTZ (for example production), this file changes nothing.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'payment_logs' AND column_name = 'paid_for' AND data_type = 'text'
  ) THEN
    ALTER TABLE "payment_logs" ALTER COLUMN "paid_for" TYPE TIMESTAMPTZ(6) USING "paid_for"::TIMESTAMPTZ;
  END IF;
END $$;

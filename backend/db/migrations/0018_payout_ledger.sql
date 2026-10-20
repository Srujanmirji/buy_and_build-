CREATE SCHEMA "payouts";
--> statement-breakpoint
CREATE TYPE "payouts"."payout_entry_type" AS ENUM('sale', 'payout', 'adjustment');--> statement-breakpoint
CREATE TABLE "payouts"."ledger_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"seller_id" uuid NOT NULL,
	"entry_type" "payouts"."payout_entry_type" NOT NULL,
	"amount_paise" bigint NOT NULL,
	"gross_paise" bigint,
	"commission_paise" bigint,
	"order_id" uuid,
	"note" text NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payouts_sale_is_positive" CHECK ("payouts"."ledger_entries"."entry_type" <> 'sale' or "payouts"."ledger_entries"."amount_paise" > 0),
	CONSTRAINT "payouts_payout_is_negative" CHECK ("payouts"."ledger_entries"."entry_type" <> 'payout' or "payouts"."ledger_entries"."amount_paise" < 0),
	CONSTRAINT "payouts_sale_names_its_order" CHECK ("payouts"."ledger_entries"."entry_type" <> 'sale'
        or ("payouts"."ledger_entries"."order_id" is not null
          and "payouts"."ledger_entries"."gross_paise" is not null
          and "payouts"."ledger_entries"."commission_paise" is not null)),
	CONSTRAINT "payouts_commission_within_gross" CHECK ("payouts"."ledger_entries"."commission_paise" is null
        or "payouts"."ledger_entries"."gross_paise" is null
        or "payouts"."ledger_entries"."commission_paise" between 0 and "payouts"."ledger_entries"."gross_paise"),
	CONSTRAINT "payouts_adjustment_says_why" CHECK ("payouts"."ledger_entries"."entry_type" <> 'adjustment' or length(btrim("payouts"."ledger_entries"."note")) >= 10)
);
--> statement-breakpoint
ALTER TABLE "payouts"."ledger_entries" ADD CONSTRAINT "ledger_entries_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "identity"."sellers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payouts"."ledger_entries" ADD CONSTRAINT "ledger_entries_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "orders"."orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payouts"."ledger_entries" ADD CONSTRAINT "ledger_entries_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "payouts_by_seller_idx" ON "payouts"."ledger_entries" USING btree ("seller_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "payouts_by_order_idx" ON "payouts"."ledger_entries" USING btree ("order_id");--> statement-breakpoint
/*
 * Append-only, the same way the referral ledger and the audit log already are.
 *
 * A balance is `sum(amount_paise)`. If a row can be edited, the sum stops
 * meaning anything and there is no way afterwards to tell what it once said.
 * Corrections are new rows.
 */
CREATE OR REPLACE FUNCTION payouts.reject_ledger_mutation()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION
    'payouts.ledger_entries is append-only: append an adjustment instead of %ing entry %',
    lower(TG_OP), COALESCE(OLD.id::text, '?');
END;
$$;--> statement-breakpoint
CREATE TRIGGER payouts_ledger_entries_append_only
  BEFORE UPDATE OR DELETE ON payouts.ledger_entries
  FOR EACH ROW EXECUTE FUNCTION payouts.reject_ledger_mutation();--> statement-breakpoint
/*
 * One sale entry per order, ever.
 *
 * A payment webhook that arrives twice — or a retry after a timeout — would
 * otherwise credit the seller twice for one order, and the ledger would be
 * quietly wrong in the seller's favour. The database refuses rather than the
 * code remembering to.
 */
CREATE UNIQUE INDEX payouts_one_sale_per_order_idx
  ON payouts.ledger_entries ("order_id")
  WHERE "entry_type" = 'sale';
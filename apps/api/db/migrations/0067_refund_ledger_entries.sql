ALTER TYPE "payouts"."payout_entry_type" ADD VALUE 'refund';--> statement-breakpoint
ALTER TABLE "payouts"."ledger_entries" ADD COLUMN "refund_id" uuid;--> statement-breakpoint
ALTER TABLE "payouts"."ledger_entries" ADD CONSTRAINT "ledger_entries_refund_id_refunds_id_fk" FOREIGN KEY ("refund_id") REFERENCES "orders"."refunds"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "payouts_one_entry_per_refund_idx" ON "payouts"."ledger_entries" USING btree ("refund_id") WHERE "payouts"."ledger_entries"."refund_id" is not null;--> statement-breakpoint
ALTER TABLE "payouts"."ledger_entries" ADD CONSTRAINT "payouts_refund_is_negative" CHECK (not "payouts"."ledger_entries"."entry_type"::text = 'refund' or "payouts"."ledger_entries"."amount_paise" < 0);--> statement-breakpoint
ALTER TABLE "payouts"."ledger_entries" ADD CONSTRAINT "payouts_refund_names_its_refund" CHECK (not "payouts"."ledger_entries"."entry_type"::text = 'refund'
        or ("payouts"."ledger_entries"."order_id" is not null
          and "payouts"."ledger_entries"."refund_id" is not null
          and "payouts"."ledger_entries"."gross_paise" is not null
          and "payouts"."ledger_entries"."commission_paise" is not null));
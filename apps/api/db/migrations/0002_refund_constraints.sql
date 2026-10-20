ALTER TABLE "referral"."ledger_entries" DROP CONSTRAINT IF EXISTS "withdrawal_id_only_on_withdrawal";--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "ledger_one_refund_per_withdrawal_idx" ON "referral"."ledger_entries" USING btree ("withdrawal_id") WHERE "referral"."ledger_entries"."entry_type" = 'refund';--> statement-breakpoint
ALTER TABLE "referral"."ledger_entries" ADD CONSTRAINT "refund_is_positive" CHECK ("referral"."ledger_entries"."entry_type" <> 'refund' or "referral"."ledger_entries"."points" > 0);--> statement-breakpoint
ALTER TABLE "referral"."ledger_entries" ADD CONSTRAINT "refund_names_its_request" CHECK ("referral"."ledger_entries"."entry_type" <> 'refund' or "referral"."ledger_entries"."withdrawal_id" is not null);--> statement-breakpoint
ALTER TABLE "referral"."ledger_entries" ADD CONSTRAINT "withdrawal_id_only_on_withdrawal" CHECK ("referral"."ledger_entries"."entry_type" in ('withdrawal', 'refund') or "referral"."ledger_entries"."withdrawal_id" is null);

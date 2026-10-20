-- Split deliberately: a new enum value cannot be USED in the transaction
-- that adds it, and every constraint below references 'refund'. Those live
-- in 0002.
ALTER TYPE "referral"."ledger_entry_type" ADD VALUE IF NOT EXISTS 'refund';

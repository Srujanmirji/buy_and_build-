-- destructive-ok: drops a rule only, and deletes and rewrites nothing
-- rollback-ok: the previous version looks for a repeat itself under the buyer's row lock, so it still refuses one. Go back by redeploying it; never add this rule again, because repeats already stored would make that migration fail
ALTER TABLE "orders"."material_enquiries" DROP CONSTRAINT "material_enquiries_once";
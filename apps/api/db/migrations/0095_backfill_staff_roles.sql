-- Accounts that were staff under the single users.role column keep their access:
-- admin -> head_admin, verifier -> verifier. Data only, safe to re-run.
INSERT INTO "identity"."staff_roles" ("user_id", "staff_role")
SELECT "id", 'head_admin' FROM "identity"."users" WHERE "role" = 'admin'
ON CONFLICT ("user_id", "staff_role") DO NOTHING;--> statement-breakpoint
INSERT INTO "identity"."staff_roles" ("user_id", "staff_role")
SELECT "id", 'verifier' FROM "identity"."users" WHERE "role" = 'verifier'
ON CONFLICT ("user_id", "staff_role") DO NOTHING;


ALTER TABLE "identity"."users" ADD COLUMN "blocked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "identity"."users" ADD COLUMN "blocked_reason" text;--> statement-breakpoint
ALTER TABLE "identity"."users" ADD COLUMN "blocked_by" uuid;--> statement-breakpoint
ALTER TABLE "identity"."users" ADD CONSTRAINT "users_blocked_by_users_id_fk" FOREIGN KEY ("blocked_by") REFERENCES "identity"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."users" ADD CONSTRAINT "users_blocked_pair_check" CHECK ((("identity"."users"."blocked_at" is null) = ("identity"."users"."blocked_reason" is null)));--> statement-breakpoint
ALTER TABLE "identity"."users" ADD CONSTRAINT "users_blocked_reason_check" CHECK (("identity"."users"."blocked_reason" is null or char_length(btrim("identity"."users"."blocked_reason")) between 3 and 500));--> statement-breakpoint
CREATE TABLE "identity"."staff_roles" (
	"user_id" uuid NOT NULL,
	"staff_role" text NOT NULL,
	"granted_by" uuid,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_roles_user_id_staff_role_pk" PRIMARY KEY("user_id","staff_role"),
	CONSTRAINT "staff_roles_role_check" CHECK ("identity"."staff_roles"."staff_role" in ('head_admin', 'finance', 'moderator', 'verifier', 'catalogue_ops', 'support'))
);--> statement-breakpoint
ALTER TABLE "identity"."staff_roles" ADD CONSTRAINT "staff_roles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."staff_roles" ADD CONSTRAINT "staff_roles_granted_by_users_id_fk" FOREIGN KEY ("granted_by") REFERENCES "identity"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "staff_roles_role_idx" ON "identity"."staff_roles" USING btree ("staff_role");--> statement-breakpoint
INSERT INTO "identity"."staff_roles" ("user_id", "staff_role")
SELECT "id", 'head_admin' FROM "identity"."users" WHERE "role" = 'admin'
ON CONFLICT ("user_id", "staff_role") DO NOTHING;--> statement-breakpoint
INSERT INTO "identity"."staff_roles" ("user_id", "staff_role")
SELECT "id", 'verifier' FROM "identity"."users" WHERE "role" = 'verifier'
ON CONFLICT ("user_id", "staff_role") DO NOTHING;

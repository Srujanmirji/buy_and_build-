CREATE TABLE "catalogue"."seller_picks" (
	"seller_id" uuid NOT NULL,
	"sku_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "seller_picks_seller_id_sku_id_pk" PRIMARY KEY("seller_id","sku_id")
);
--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD COLUMN "product_type" text;--> statement-breakpoint
ALTER TABLE "catalogue"."subcategories" ADD COLUMN "parent_slug" text;--> statement-breakpoint
ALTER TABLE "catalogue"."seller_picks" ADD CONSTRAINT "seller_picks_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "identity"."sellers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogue"."seller_picks" ADD CONSTRAINT "seller_picks_sku_id_skus_id_fk" FOREIGN KEY ("sku_id") REFERENCES "catalogue"."skus"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD CONSTRAINT "skus_product_type_subcategories_slug_fk" FOREIGN KEY ("product_type") REFERENCES "catalogue"."subcategories"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogue"."subcategories" ADD CONSTRAINT "subcategories_parent_slug_subcategories_slug_fk" FOREIGN KEY ("parent_slug") REFERENCES "catalogue"."subcategories"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD CONSTRAINT "skus_type_needs_subcategory" CHECK ("catalogue"."skus"."product_type" is null or "catalogue"."skus"."subcategory" is not null);--> statement-breakpoint
ALTER TABLE "catalogue"."subcategories" ADD CONSTRAINT "subcategories_parent_check" CHECK ("catalogue"."subcategories"."parent_slug" <> "catalogue"."subcategories"."slug");
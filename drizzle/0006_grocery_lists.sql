CREATE TABLE "grocery_lists" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "grocery_lists_name_not_blank" CHECK (length(trim("grocery_lists"."name")) > 0)
);
--> statement-breakpoint
ALTER TABLE "grocery_lists" ADD CONSTRAINT "grocery_lists_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "grocery_lists_user_archived_idx" ON "grocery_lists" USING btree ("user_id","archived_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "grocery_lists_one_default_per_user" ON "grocery_lists" USING btree ("user_id") WHERE "grocery_lists"."is_default" = true;
--> statement-breakpoint
CREATE TABLE "grocery_list_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"list_id" uuid NOT NULL,
	"canonical_product_id" uuid,
	"preferred_retailer_id" uuid,
	"name" text NOT NULL,
	"normalized_name" text,
	"category_id" uuid,
	"quantity" numeric(10, 3) DEFAULT '1' NOT NULL,
	"unit" text,
	"checked" boolean DEFAULT false NOT NULL,
	"notes" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "grocery_list_items_name_not_blank" CHECK (length(trim("grocery_list_items"."name")) > 0),
	CONSTRAINT "grocery_list_items_quantity_positive" CHECK ("grocery_list_items"."quantity" > 0)
);
--> statement-breakpoint
ALTER TABLE "grocery_list_items" ADD CONSTRAINT "grocery_list_items_list_id_grocery_lists_id_fk" FOREIGN KEY ("list_id") REFERENCES "public"."grocery_lists"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "grocery_list_items" ADD CONSTRAINT "grocery_list_items_canonical_product_id_canonical_products_id_fk" FOREIGN KEY ("canonical_product_id") REFERENCES "public"."canonical_products"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "grocery_list_items" ADD CONSTRAINT "grocery_list_items_preferred_retailer_id_retailers_id_fk" FOREIGN KEY ("preferred_retailer_id") REFERENCES "public"."retailers"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "grocery_list_items" ADD CONSTRAINT "grocery_list_items_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "grocery_list_items_list_checked_idx" ON "grocery_list_items" USING btree ("list_id","checked");
--> statement-breakpoint
CREATE INDEX "grocery_list_items_list_category_idx" ON "grocery_list_items" USING btree ("list_id","category_id");
--> statement-breakpoint
CREATE INDEX "grocery_list_items_canonical_idx" ON "grocery_list_items" USING btree ("canonical_product_id");
--> statement-breakpoint
CREATE INDEX "grocery_list_items_preferred_retailer_idx" ON "grocery_list_items" USING btree ("preferred_retailer_id");
--> statement-breakpoint
CREATE INDEX "grocery_list_items_category_idx" ON "grocery_list_items" USING btree ("category_id");

CREATE TABLE "deal_generation_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"preferences_snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"error_summary" text,
	"idempotency_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "deal_generation_requests_status_valid" CHECK ("deal_generation_requests"."status" IN ('queued', 'waiting_for_catalog', 'processing', 'completed', 'partial', 'failed', 'cancelled')),
	CONSTRAINT "deal_generation_requests_terminal_completed_at" CHECK ((
        ("deal_generation_requests"."status" IN ('completed', 'partial', 'failed', 'cancelled') AND "deal_generation_requests"."completed_at" IS NOT NULL)
        OR ("deal_generation_requests"."status" IN ('queued', 'waiting_for_catalog', 'processing') AND "deal_generation_requests"."completed_at" IS NULL)
      ))
);
--> statement-breakpoint
ALTER TABLE "deal_generation_requests" ADD CONSTRAINT "deal_generation_requests_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "deal_generation_requests_user_requested_idx" ON "deal_generation_requests" USING btree ("user_id","requested_at");
--> statement-breakpoint
CREATE INDEX "deal_generation_requests_status_idx" ON "deal_generation_requests" USING btree ("status");
--> statement-breakpoint
CREATE UNIQUE INDEX "deal_generation_requests_user_idempotency_unique" ON "deal_generation_requests" USING btree ("user_id","idempotency_key") WHERE "deal_generation_requests"."idempotency_key" IS NOT NULL;
--> statement-breakpoint
CREATE TABLE "deal_generation_request_retailers" (
	"request_id" uuid NOT NULL,
	"retailer_id" uuid NOT NULL,
	"catalog_collection_run_id" uuid,
	"status" text DEFAULT 'pending' NOT NULL,
	"error_summary" text,
	"data_as_of" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "deal_generation_request_retailers_request_id_retailer_id_pk" PRIMARY KEY("request_id","retailer_id"),
	CONSTRAINT "deal_generation_request_retailers_status_valid" CHECK ("deal_generation_request_retailers"."status" IN ('pending', 'using_fresh_catalog', 'waiting_for_collection', 'collected', 'failed', 'skipped', 'unavailable'))
);
--> statement-breakpoint
ALTER TABLE "deal_generation_request_retailers" ADD CONSTRAINT "deal_generation_request_retailers_request_id_deal_generation_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."deal_generation_requests"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "deal_generation_request_retailers" ADD CONSTRAINT "deal_generation_request_retailers_retailer_id_retailers_id_fk" FOREIGN KEY ("retailer_id") REFERENCES "public"."retailers"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "deal_generation_request_retailers" ADD CONSTRAINT "deal_generation_request_retailers_catalog_collection_run_id_catalog_collection_runs_id_fk" FOREIGN KEY ("catalog_collection_run_id") REFERENCES "public"."catalog_collection_runs"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "deal_generation_request_retailers_run_idx" ON "deal_generation_request_retailers" USING btree ("catalog_collection_run_id");
--> statement-breakpoint
CREATE INDEX "deal_generation_request_retailers_retailer_idx" ON "deal_generation_request_retailers" USING btree ("retailer_id");
--> statement-breakpoint
CREATE TABLE "generated_collections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"name" text NOT NULL,
	"preferences_snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text DEFAULT 'ready' NOT NULL,
	"warnings" jsonb,
	"data_as_of" timestamp with time zone,
	"item_count" integer DEFAULT 0 NOT NULL,
	"generated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "generated_collections_status_valid" CHECK ("generated_collections"."status" IN ('ready', 'partial')),
	CONSTRAINT "generated_collections_name_not_blank" CHECK (length(trim("generated_collections"."name")) > 0),
	CONSTRAINT "generated_collections_item_count_nonnegative" CHECK ("generated_collections"."item_count" >= 0)
);
--> statement-breakpoint
ALTER TABLE "generated_collections" ADD CONSTRAINT "generated_collections_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "generated_collections" ADD CONSTRAINT "generated_collections_request_id_deal_generation_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."deal_generation_requests"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "generated_collections_request_unique" ON "generated_collections" USING btree ("request_id");
--> statement-breakpoint
CREATE INDEX "generated_collections_user_generated_idx" ON "generated_collections" USING btree ("user_id","generated_at");
--> statement-breakpoint
CREATE TABLE "generated_collection_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"collection_id" uuid NOT NULL,
	"canonical_product_id" uuid,
	"retailer_listing_id" uuid,
	"promotion_id" uuid,
	"retailer_id" uuid NOT NULL,
	"retailer_name" text NOT NULL,
	"product_name" text NOT NULL,
	"brand" text,
	"category_id" uuid,
	"category_slug" text,
	"size_quantity" numeric(10, 3),
	"size_unit" text,
	"size_reliable" boolean DEFAULT false NOT NULL,
	"image_url" text,
	"product_url" text,
	"regular_price" numeric(12, 2),
	"promo_price" numeric(12, 2),
	"effective_price" numeric(12, 2),
	"currency" char(3) DEFAULT 'USD' NOT NULL,
	"unit_price" numeric(12, 4),
	"unit_price_unit" text,
	"promotion_type" text,
	"promotion_conditions_text" text,
	"promotion_details" jsonb,
	"valid_from" timestamp with time zone,
	"valid_until" timestamp with time zone,
	"observed_at" timestamp with time zone,
	"data_as_of" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "generated_collection_items_names_not_blank" CHECK (length(trim("generated_collection_items"."retailer_name")) > 0 AND length(trim("generated_collection_items"."product_name")) > 0),
	CONSTRAINT "generated_collection_items_prices_nonnegative" CHECK ((
        ("generated_collection_items"."regular_price" IS NULL OR "generated_collection_items"."regular_price" >= 0)
        AND ("generated_collection_items"."promo_price" IS NULL OR "generated_collection_items"."promo_price" >= 0)
        AND ("generated_collection_items"."effective_price" IS NULL OR "generated_collection_items"."effective_price" >= 0)
      )),
	CONSTRAINT "generated_collection_items_currency_valid" CHECK ("generated_collection_items"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "generated_collection_items_size_positive" CHECK ("generated_collection_items"."size_quantity" IS NULL OR "generated_collection_items"."size_quantity" > 0),
	CONSTRAINT "generated_collection_items_unit_price_reliable" CHECK ("generated_collection_items"."unit_price" IS NULL OR ("generated_collection_items"."size_reliable" = true AND "generated_collection_items"."unit_price" > 0)),
	CONSTRAINT "generated_collection_items_validity_order" CHECK ("generated_collection_items"."valid_from" IS NULL OR "generated_collection_items"."valid_until" IS NULL OR "generated_collection_items"."valid_until" >= "generated_collection_items"."valid_from")
);
--> statement-breakpoint
ALTER TABLE "generated_collection_items" ADD CONSTRAINT "generated_collection_items_collection_id_generated_collections_id_fk" FOREIGN KEY ("collection_id") REFERENCES "public"."generated_collections"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "generated_collection_items" ADD CONSTRAINT "generated_collection_items_canonical_product_id_canonical_products_id_fk" FOREIGN KEY ("canonical_product_id") REFERENCES "public"."canonical_products"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "generated_collection_items" ADD CONSTRAINT "generated_collection_items_retailer_listing_id_retailer_listings_id_fk" FOREIGN KEY ("retailer_listing_id") REFERENCES "public"."retailer_listings"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "generated_collection_items" ADD CONSTRAINT "generated_collection_items_promotion_id_promotions_id_fk" FOREIGN KEY ("promotion_id") REFERENCES "public"."promotions"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "generated_collection_items" ADD CONSTRAINT "generated_collection_items_retailer_id_retailers_id_fk" FOREIGN KEY ("retailer_id") REFERENCES "public"."retailers"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "generated_collection_items" ADD CONSTRAINT "generated_collection_items_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "generated_collection_items_collection_idx" ON "generated_collection_items" USING btree ("collection_id");
--> statement-breakpoint
CREATE INDEX "generated_collection_items_canonical_idx" ON "generated_collection_items" USING btree ("canonical_product_id");
--> statement-breakpoint
CREATE INDEX "generated_collection_items_listing_idx" ON "generated_collection_items" USING btree ("retailer_listing_id");
--> statement-breakpoint
CREATE INDEX "generated_collection_items_promotion_idx" ON "generated_collection_items" USING btree ("promotion_id");
--> statement-breakpoint
CREATE INDEX "generated_collection_items_retailer_idx" ON "generated_collection_items" USING btree ("retailer_id");
--> statement-breakpoint
CREATE INDEX "generated_collection_items_category_idx" ON "generated_collection_items" USING btree ("category_id");

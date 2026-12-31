CREATE TABLE "canonical_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"canonical_name" text NOT NULL,
	"brand" text,
	"variant" text,
	"category_id" uuid,
	"size_quantity" numeric(10, 3),
	"size_unit" text,
	"description" text,
	"image_url" text,
	"search_text" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "canonical_products_name_not_blank" CHECK (length(trim("canonical_products"."canonical_name")) > 0),
	CONSTRAINT "canonical_products_size_positive" CHECK ("canonical_products"."size_quantity" IS NULL OR "canonical_products"."size_quantity" > 0)
);
--> statement-breakpoint
ALTER TABLE "canonical_products" ADD CONSTRAINT "canonical_products_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "canonical_products_category_id_idx" ON "canonical_products" USING btree ("category_id");
--> statement-breakpoint
CREATE TABLE "retailer_listings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"retailer_id" uuid NOT NULL,
	"canonical_product_id" uuid,
	"match_status" text DEFAULT 'unmatched' NOT NULL,
	"match_confidence" numeric(4, 3),
	"matched_at" timestamp with time zone,
	"match_method" text,
	"source_key" text NOT NULL,
	"external_id" text,
	"gtin" text,
	"title" text NOT NULL,
	"brand" text,
	"description" text,
	"category_id" uuid,
	"retailer_category" text,
	"size_quantity" numeric(10, 3),
	"size_unit" text,
	"size_reliable" boolean DEFAULT false NOT NULL,
	"image_url" text,
	"product_url" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "retailer_listings_match_status_valid" CHECK ("retailer_listings"."match_status" IN ('unmatched', 'candidate', 'confirmed')),
	CONSTRAINT "retailer_listings_match_status_consistent" CHECK ((
        ("retailer_listings"."match_status" = 'confirmed' AND "retailer_listings"."canonical_product_id" IS NOT NULL)
        OR ("retailer_listings"."match_status" IN ('unmatched', 'candidate') AND "retailer_listings"."canonical_product_id" IS NULL)
      )),
	CONSTRAINT "retailer_listings_match_confidence_range" CHECK ("retailer_listings"."match_confidence" IS NULL OR ("retailer_listings"."match_confidence" >= 0 AND "retailer_listings"."match_confidence" <= 1)),
	CONSTRAINT "retailer_listings_source_key_not_blank" CHECK (length(trim("retailer_listings"."source_key")) > 0),
	CONSTRAINT "retailer_listings_title_not_blank" CHECK (length(trim("retailer_listings"."title")) > 0),
	CONSTRAINT "retailer_listings_size_positive" CHECK ("retailer_listings"."size_quantity" IS NULL OR "retailer_listings"."size_quantity" > 0),
	CONSTRAINT "retailer_listings_gtin_digits" CHECK ("retailer_listings"."gtin" IS NULL OR "retailer_listings"."gtin" ~ '^[0-9]+$')
);
--> statement-breakpoint
ALTER TABLE "retailer_listings" ADD CONSTRAINT "retailer_listings_retailer_id_retailers_id_fk" FOREIGN KEY ("retailer_id") REFERENCES "public"."retailers"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "retailer_listings" ADD CONSTRAINT "retailer_listings_canonical_product_id_canonical_products_id_fk" FOREIGN KEY ("canonical_product_id") REFERENCES "public"."canonical_products"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "retailer_listings" ADD CONSTRAINT "retailer_listings_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "retailer_listings_retailer_source_key_unique" ON "retailer_listings" USING btree ("retailer_id","source_key");
--> statement-breakpoint
CREATE UNIQUE INDEX "retailer_listings_retailer_external_id_unique" ON "retailer_listings" USING btree ("retailer_id","external_id") WHERE "retailer_listings"."external_id" IS NOT NULL;
--> statement-breakpoint
CREATE INDEX "retailer_listings_retailer_canonical_idx" ON "retailer_listings" USING btree ("retailer_id","canonical_product_id");
--> statement-breakpoint
CREATE INDEX "retailer_listings_canonical_idx" ON "retailer_listings" USING btree ("canonical_product_id");
--> statement-breakpoint
CREATE INDEX "retailer_listings_retailer_active_category_idx" ON "retailer_listings" USING btree ("retailer_id","is_active","category_id");
--> statement-breakpoint
CREATE INDEX "retailer_listings_category_idx" ON "retailer_listings" USING btree ("category_id");
--> statement-breakpoint
CREATE TABLE "product_match_candidates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" uuid NOT NULL,
	"canonical_product_id" uuid NOT NULL,
	"score" numeric(4, 3) NOT NULL,
	"method" text NOT NULL,
	"reasons" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text DEFAULT 'candidate' NOT NULL,
	"decided_by_user_id" uuid,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_match_candidates_score_range" CHECK ("product_match_candidates"."score" >= 0 AND "product_match_candidates"."score" <= 1),
	CONSTRAINT "product_match_candidates_status_valid" CHECK ("product_match_candidates"."status" IN ('candidate', 'confirmed', 'rejected'))
);
--> statement-breakpoint
ALTER TABLE "product_match_candidates" ADD CONSTRAINT "product_match_candidates_listing_id_retailer_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."retailer_listings"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "product_match_candidates" ADD CONSTRAINT "product_match_candidates_canonical_product_id_canonical_products_id_fk" FOREIGN KEY ("canonical_product_id") REFERENCES "public"."canonical_products"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "product_match_candidates" ADD CONSTRAINT "product_match_candidates_decided_by_user_id_user_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "product_match_candidates_listing_canonical_unique" ON "product_match_candidates" USING btree ("listing_id","canonical_product_id");
--> statement-breakpoint
CREATE INDEX "product_match_candidates_canonical_idx" ON "product_match_candidates" USING btree ("canonical_product_id");
--> statement-breakpoint
CREATE INDEX "product_match_candidates_status_idx" ON "product_match_candidates" USING btree ("status");
--> statement-breakpoint
CREATE INDEX "product_match_candidates_decided_by_idx" ON "product_match_candidates" USING btree ("decided_by_user_id");

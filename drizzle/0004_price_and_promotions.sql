CREATE TABLE "price_observations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" uuid NOT NULL,
	"collection_run_id" uuid NOT NULL,
	"observed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"regular_price" numeric(12, 2) NOT NULL,
	"currency" char(3) DEFAULT 'USD' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "price_observations_regular_price_nonnegative" CHECK ("price_observations"."regular_price" >= 0),
	CONSTRAINT "price_observations_currency_valid" CHECK ("price_observations"."currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
ALTER TABLE "price_observations" ADD CONSTRAINT "price_observations_listing_id_retailer_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."retailer_listings"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "price_observations" ADD CONSTRAINT "price_observations_collection_run_id_catalog_collection_runs_id_fk" FOREIGN KEY ("collection_run_id") REFERENCES "public"."catalog_collection_runs"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "price_observations_run_listing_unique" ON "price_observations" USING btree ("collection_run_id","listing_id");
--> statement-breakpoint
CREATE INDEX "price_observations_listing_observed_idx" ON "price_observations" USING btree ("listing_id","observed_at");
--> statement-breakpoint
CREATE INDEX "price_observations_run_idx" ON "price_observations" USING btree ("collection_run_id");
--> statement-breakpoint
CREATE TABLE "promotions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" uuid NOT NULL,
	"collection_run_id" uuid NOT NULL,
	"promotion_type" text NOT NULL,
	"promo_price" numeric(12, 2),
	"discount_percent" numeric(5, 2),
	"discount_amount" numeric(12, 2),
	"buy_quantity" integer,
	"get_quantity" integer,
	"min_quantity" integer,
	"min_subtotal" numeric(12, 2),
	"membership_required" boolean DEFAULT false NOT NULL,
	"coupon_code" text,
	"conditions_text" text,
	"valid_from" timestamp with time zone,
	"valid_until" timestamp with time zone,
	"validity_text" text,
	"status" text DEFAULT 'active' NOT NULL,
	"source_promotion_key" text,
	"fingerprint" text NOT NULL,
	"observed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone,
	"superseded_at" timestamp with time zone,
	"source_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "promotions_type_valid" CHECK ("promotions"."promotion_type" IN ('sale', 'bogo', 'multi_buy', 'percent_off', 'amount_off', 'member', 'coupon')),
	CONSTRAINT "promotions_status_valid" CHECK ("promotions"."status" IN ('active', 'expired', 'unverified', 'unavailable')),
	CONSTRAINT "promotions_promo_price_nonnegative" CHECK ("promotions"."promo_price" IS NULL OR "promotions"."promo_price" >= 0),
	CONSTRAINT "promotions_discount_percent_range" CHECK ("promotions"."discount_percent" IS NULL OR ("promotions"."discount_percent" > 0 AND "promotions"."discount_percent" <= 100)),
	CONSTRAINT "promotions_discount_amount_nonnegative" CHECK ("promotions"."discount_amount" IS NULL OR "promotions"."discount_amount" >= 0),
	CONSTRAINT "promotions_quantities_positive" CHECK ((
        ("promotions"."buy_quantity" IS NULL OR "promotions"."buy_quantity" > 0)
        AND ("promotions"."get_quantity" IS NULL OR "promotions"."get_quantity" > 0)
        AND ("promotions"."min_quantity" IS NULL OR "promotions"."min_quantity" > 0)
      )),
	CONSTRAINT "promotions_min_subtotal_nonnegative" CHECK ("promotions"."min_subtotal" IS NULL OR "promotions"."min_subtotal" >= 0),
	CONSTRAINT "promotions_validity_order" CHECK ("promotions"."valid_from" IS NULL OR "promotions"."valid_until" IS NULL OR "promotions"."valid_until" >= "promotions"."valid_from"),
	CONSTRAINT "promotions_fingerprint_not_blank" CHECK (length(trim("promotions"."fingerprint")) > 0)
);
--> statement-breakpoint
ALTER TABLE "promotions" ADD CONSTRAINT "promotions_listing_id_retailer_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."retailer_listings"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "promotions" ADD CONSTRAINT "promotions_collection_run_id_catalog_collection_runs_id_fk" FOREIGN KEY ("collection_run_id") REFERENCES "public"."catalog_collection_runs"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "promotions_run_listing_fingerprint_unique" ON "promotions" USING btree ("collection_run_id","listing_id","fingerprint");
--> statement-breakpoint
CREATE INDEX "promotions_listing_validity_idx" ON "promotions" USING btree ("listing_id","valid_until","status");
--> statement-breakpoint
CREATE INDEX "promotions_listing_observed_idx" ON "promotions" USING btree ("listing_id","observed_at");
--> statement-breakpoint
CREATE INDEX "promotions_status_validity_idx" ON "promotions" USING btree ("status","valid_until");
--> statement-breakpoint
CREATE INDEX "promotions_run_idx" ON "promotions" USING btree ("collection_run_id");

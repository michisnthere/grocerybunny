ALTER TABLE "retailer_listings" DROP CONSTRAINT "retailer_listings_canonical_product_id_canonical_products_id_fk";
--> statement-breakpoint
ALTER TABLE "generated_collections" DROP CONSTRAINT "generated_collections_request_id_deal_generation_requests_id_fk";
--> statement-breakpoint
ALTER TABLE "retailer_listings" ADD CONSTRAINT "retailer_listings_canonical_product_id_canonical_products_id_fk" FOREIGN KEY ("canonical_product_id") REFERENCES "public"."canonical_products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "deal_generation_requests_id_user_unique" ON "deal_generation_requests" USING btree ("id","user_id");--> statement-breakpoint
ALTER TABLE "generated_collections" ADD CONSTRAINT "generated_collections_request_owner_fk" FOREIGN KEY ("request_id","user_id") REFERENCES "public"."deal_generation_requests"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_collection_runs" ADD CONSTRAINT "catalog_collection_runs_running_lease" CHECK ("catalog_collection_runs"."status" <> 'running' OR (
        "catalog_collection_runs"."started_at" IS NOT NULL
        AND "catalog_collection_runs"."heartbeat_at" IS NOT NULL
        AND "catalog_collection_runs"."lease_expires_at" IS NOT NULL
        AND "catalog_collection_runs"."heartbeat_at" >= "catalog_collection_runs"."started_at"
        AND "catalog_collection_runs"."lease_expires_at" > "catalog_collection_runs"."heartbeat_at"
      ));
--> statement-breakpoint
-- Every Better Auth user must get its application profile in the same
-- transaction as the user insert (Better Auth create.after hooks run only
-- after commit, so a trigger is used for true atomicity).
INSERT INTO "user_profiles" ("user_id", "contact_email")
SELECT
  "user"."id",
  CASE
    WHEN lower("user"."email") LIKE '%@users.grocerybunny.invalid' THEN NULL
    ELSE lower("user"."email")
  END
FROM "user"
ON CONFLICT ("user_id") DO NOTHING;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "create_user_profile_on_user_insert"() RETURNS trigger AS $$
BEGIN
  INSERT INTO "user_profiles" ("user_id", "contact_email")
  VALUES (
    NEW."id",
    CASE
      WHEN lower(NEW."email") LIKE '%@users.grocerybunny.invalid' THEN NULL
      ELSE lower(NEW."email")
    END
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER "user_create_profile"
AFTER INSERT ON "user"
FOR EACH ROW
EXECUTE FUNCTION "create_user_profile_on_user_insert"();
--> statement-breakpoint
-- Price observations are immutable history. Direct application UPDATE/DELETE
-- is rejected, while deletes caused by an FK cascade (e.g., an administrative
-- catalog-listing cleanup) are allowed via pg_trigger_depth().
CREATE OR REPLACE FUNCTION "guard_price_observation_history"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'price_observations rows are immutable; insert a new observation instead'
      USING ERRCODE = '23514';
  END IF;

  IF pg_trigger_depth() > 1 THEN
    RETURN OLD;
  END IF;

  RAISE EXCEPTION 'price_observations rows may not be deleted directly; deactivate the catalog listing or use an approved retention procedure'
    USING ERRCODE = '23514';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER "price_observations_guard_history"
BEFORE UPDATE OR DELETE ON "price_observations"
FOR EACH ROW
EXECUTE FUNCTION "guard_price_observation_history"();
--> statement-breakpoint
-- Promotion terms/prices are immutable history; only lifecycle fields
-- (status, last_seen_at, superseded_at, updated_at) may change after insert.
-- Direct DELETE is rejected; FK-cascade cleanup is allowed.
CREATE OR REPLACE FUNCTION "guard_promotion_history"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW."id" IS DISTINCT FROM OLD."id"
      OR NEW."listing_id" IS DISTINCT FROM OLD."listing_id"
      OR NEW."collection_run_id" IS DISTINCT FROM OLD."collection_run_id"
      OR NEW."promotion_type" IS DISTINCT FROM OLD."promotion_type"
      OR NEW."promo_price" IS DISTINCT FROM OLD."promo_price"
      OR NEW."discount_percent" IS DISTINCT FROM OLD."discount_percent"
      OR NEW."discount_amount" IS DISTINCT FROM OLD."discount_amount"
      OR NEW."buy_quantity" IS DISTINCT FROM OLD."buy_quantity"
      OR NEW."get_quantity" IS DISTINCT FROM OLD."get_quantity"
      OR NEW."min_quantity" IS DISTINCT FROM OLD."min_quantity"
      OR NEW."min_subtotal" IS DISTINCT FROM OLD."min_subtotal"
      OR NEW."membership_required" IS DISTINCT FROM OLD."membership_required"
      OR NEW."coupon_code" IS DISTINCT FROM OLD."coupon_code"
      OR NEW."conditions_text" IS DISTINCT FROM OLD."conditions_text"
      OR NEW."valid_from" IS DISTINCT FROM OLD."valid_from"
      OR NEW."valid_until" IS DISTINCT FROM OLD."valid_until"
      OR NEW."validity_text" IS DISTINCT FROM OLD."validity_text"
      OR NEW."source_promotion_key" IS DISTINCT FROM OLD."source_promotion_key"
      OR NEW."fingerprint" IS DISTINCT FROM OLD."fingerprint"
      OR NEW."observed_at" IS DISTINCT FROM OLD."observed_at"
      OR NEW."source_url" IS DISTINCT FROM OLD."source_url"
      OR NEW."created_at" IS DISTINCT FROM OLD."created_at"
    THEN
      RAISE EXCEPTION 'promotion terms are immutable; only status, last_seen_at, superseded_at, and updated_at may change'
        USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  IF pg_trigger_depth() > 1 THEN
    RETURN OLD;
  END IF;

  RAISE EXCEPTION 'promotions rows may not be deleted directly; expire/supersede them or use an approved retention procedure'
    USING ERRCODE = '23514';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER "promotions_guard_history"
BEFORE UPDATE OR DELETE ON "promotions"
FOR EACH ROW
EXECUTE FUNCTION "guard_promotion_history"();
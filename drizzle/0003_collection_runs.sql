CREATE TABLE "catalog_collection_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"retailer_id" uuid NOT NULL,
	"trigger" text DEFAULT 'on_demand' NOT NULL,
	"requested_by_user_id" uuid,
	"status" text DEFAULT 'queued' NOT NULL,
	"idempotency_key" text,
	"queued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"heartbeat_at" timestamp with time zone,
	"lease_expires_at" timestamp with time zone,
	"attempt_count" integer DEFAULT 1 NOT NULL,
	"items_seen" integer DEFAULT 0 NOT NULL,
	"items_created" integer DEFAULT 0 NOT NULL,
	"items_updated" integer DEFAULT 0 NOT NULL,
	"items_rejected" integer DEFAULT 0 NOT NULL,
	"error_summary" text,
	"error_details" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalog_collection_runs_trigger_valid" CHECK ("catalog_collection_runs"."trigger" IN ('on_demand')),
	CONSTRAINT "catalog_collection_runs_status_valid" CHECK ("catalog_collection_runs"."status" IN ('queued', 'running', 'succeeded', 'partial', 'failed', 'cancelled', 'timed_out')),
	CONSTRAINT "catalog_collection_runs_status_timestamps" CHECK ((
        ("catalog_collection_runs"."status" IN ('succeeded', 'partial', 'failed', 'cancelled', 'timed_out') AND "catalog_collection_runs"."finished_at" IS NOT NULL)
        OR ("catalog_collection_runs"."status" IN ('queued', 'running') AND "catalog_collection_runs"."finished_at" IS NULL)
      )),
	CONSTRAINT "catalog_collection_runs_running_started" CHECK ("catalog_collection_runs"."status" <> 'running' OR "catalog_collection_runs"."started_at" IS NOT NULL),
	CONSTRAINT "catalog_collection_runs_attempt_positive" CHECK ("catalog_collection_runs"."attempt_count" > 0),
	CONSTRAINT "catalog_collection_runs_counts_nonnegative" CHECK ("catalog_collection_runs"."items_seen" >= 0 AND "catalog_collection_runs"."items_created" >= 0 AND "catalog_collection_runs"."items_updated" >= 0 AND "catalog_collection_runs"."items_rejected" >= 0)
);
--> statement-breakpoint
ALTER TABLE "catalog_collection_runs" ADD CONSTRAINT "catalog_collection_runs_retailer_id_retailers_id_fk" FOREIGN KEY ("retailer_id") REFERENCES "public"."retailers"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "catalog_collection_runs" ADD CONSTRAINT "catalog_collection_runs_requested_by_user_id_user_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_collection_runs_one_active_per_retailer" ON "catalog_collection_runs" USING btree ("retailer_id") WHERE "catalog_collection_runs"."status" IN ('queued', 'running');
--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_collection_runs_idempotency_key_unique" ON "catalog_collection_runs" USING btree ("idempotency_key") WHERE "catalog_collection_runs"."idempotency_key" IS NOT NULL;
--> statement-breakpoint
CREATE INDEX "catalog_collection_runs_retailer_finished_idx" ON "catalog_collection_runs" USING btree ("retailer_id","finished_at");
--> statement-breakpoint
CREATE INDEX "catalog_collection_runs_status_lease_idx" ON "catalog_collection_runs" USING btree ("status","lease_expires_at");
--> statement-breakpoint
CREATE INDEX "catalog_collection_runs_requested_by_idx" ON "catalog_collection_runs" USING btree ("requested_by_user_id");

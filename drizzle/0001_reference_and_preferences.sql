CREATE TABLE "retailers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"timezone" text DEFAULT 'America/Chicago' NOT NULL,
	"website_url" text,
	"monogram" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"catalog_fresh_for_minutes" integer DEFAULT 1440 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "retailers_slug_not_blank" CHECK (length(trim("retailers"."slug")) > 0),
	CONSTRAINT "retailers_name_not_blank" CHECK (length(trim("retailers"."name")) > 0),
	CONSTRAINT "retailers_freshness_positive" CHECK ("retailers"."catalog_fresh_for_minutes" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX "retailers_slug_unique" ON "retailers" USING btree ("slug");
--> statement-breakpoint
CREATE TABLE "categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "categories_slug_not_blank" CHECK (length(trim("categories"."slug")) > 0),
	CONSTRAINT "categories_name_not_blank" CHECK (length(trim("categories"."name")) > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX "categories_slug_unique" ON "categories" USING btree ("slug");
--> statement-breakpoint
CREATE TABLE "user_profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"contact_email" text,
	"contact_email_verified_at" timestamp with time zone,
	"timezone" text DEFAULT 'America/Chicago' NOT NULL,
	"currency" char(3) DEFAULT 'USD' NOT NULL,
	"unit_pref" text DEFAULT 'lb' NOT NULL,
	"theme" text DEFAULT 'garden' NOT NULL,
	"highlight_lowest" boolean DEFAULT true NOT NULL,
	"show_unit_price" boolean DEFAULT true NOT NULL,
	"show_savings" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_profiles_contact_email_normalized" CHECK ("user_profiles"."contact_email" IS NULL OR (
        "user_profiles"."contact_email" = lower("user_profiles"."contact_email")
        AND "user_profiles"."contact_email" <> ''
        AND "user_profiles"."contact_email" NOT LIKE '%@users.grocerybunny.invalid'
        AND "user_profiles"."contact_email" ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
      )),
	CONSTRAINT "user_profiles_unit_pref_valid" CHECK ("user_profiles"."unit_pref" IN ('lb', 'oz', 'g', 'kg')),
	CONSTRAINT "user_profiles_theme_valid" CHECK ("user_profiles"."theme" IN ('garden', 'butter', 'blush')),
	CONSTRAINT "user_profiles_currency_valid" CHECK ("user_profiles"."currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
ALTER TABLE "user_profiles" ADD CONSTRAINT "user_profiles_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "user_profiles_contact_email_unique" ON "user_profiles" USING btree ("contact_email") WHERE "user_profiles"."contact_email" IS NOT NULL;
--> statement-breakpoint
CREATE TABLE "user_selected_retailers" (
	"user_id" uuid NOT NULL,
	"retailer_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_selected_retailers_user_id_retailer_id_pk" PRIMARY KEY("user_id","retailer_id")
);
--> statement-breakpoint
ALTER TABLE "user_selected_retailers" ADD CONSTRAINT "user_selected_retailers_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "user_selected_retailers" ADD CONSTRAINT "user_selected_retailers_retailer_id_retailers_id_fk" FOREIGN KEY ("retailer_id") REFERENCES "public"."retailers"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "user_selected_retailers_retailer_id_idx" ON "user_selected_retailers" USING btree ("retailer_id");
--> statement-breakpoint
CREATE TABLE "user_selected_categories" (
	"user_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_selected_categories_user_id_category_id_pk" PRIMARY KEY("user_id","category_id")
);
--> statement-breakpoint
ALTER TABLE "user_selected_categories" ADD CONSTRAINT "user_selected_categories_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "user_selected_categories" ADD CONSTRAINT "user_selected_categories_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "user_selected_categories_category_id_idx" ON "user_selected_categories" USING btree ("category_id");
--> statement-breakpoint
INSERT INTO "retailers" ("slug", "name", "timezone", "monogram") VALUES
  ('marianos', 'Mariano''s', 'America/Chicago', 'M'),
  ('garden-fresh', 'Garden Fresh', 'America/Chicago', 'GF'),
  ('walmart', 'Walmart', 'America/Chicago', 'W'),
  ('target', 'Target', 'America/Chicago', 'T')
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "categories" ("slug", "name", "sort_order") VALUES
  ('produce', 'Produce', 10),
  ('dairy', 'Dairy & Eggs', 20),
  ('meat', 'Meat & Poultry', 30),
  ('seafood', 'Seafood', 40),
  ('bakery', 'Bakery', 50),
  ('pantry', 'Pantry', 60),
  ('frozen', 'Frozen', 70),
  ('beverages', 'Beverages', 80),
  ('snacks', 'Snacks', 90),
  ('holiday', 'Seasonal & Holiday', 100)
ON CONFLICT ("slug") DO NOTHING;

-- Clear any reserved placeholder-domain contact emails that were stored with
-- a trailing dot (for example `x@users.grocerybunny.invalid.`) before adding
-- the stricter check constraint.
UPDATE "user_profiles"
SET "contact_email" = NULL
WHERE "contact_email" IS NOT NULL
  AND rtrim(split_part("contact_email", '@', 2), '.') = 'users.grocerybunny.invalid';
--> statement-breakpoint
ALTER TABLE "user_profiles" DROP CONSTRAINT "user_profiles_contact_email_normalized";--> statement-breakpoint
ALTER TABLE "user_profiles" ADD CONSTRAINT "user_profiles_contact_email_normalized" CHECK ("user_profiles"."contact_email" IS NULL OR (
        "user_profiles"."contact_email" = lower("user_profiles"."contact_email")
        AND "user_profiles"."contact_email" <> ''
        AND rtrim(split_part("user_profiles"."contact_email", '@', 2), '.') <> 'users.grocerybunny.invalid'
        AND "user_profiles"."contact_email" ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
      ));
--> statement-breakpoint
-- Treat trailing-dot forms of the reserved placeholder domain as placeholder
-- addresses too, so the profile trigger never copies one into contact_email.
CREATE OR REPLACE FUNCTION "create_user_profile_on_user_insert"() RETURNS trigger AS $$
BEGIN
  INSERT INTO "user_profiles" ("user_id", "contact_email")
  VALUES (
    NEW."id",
    CASE
      WHEN rtrim(split_part(lower(NEW."email"), '@', 2), '.') = 'users.grocerybunny.invalid' THEN NULL
      ELSE lower(NEW."email")
    END
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

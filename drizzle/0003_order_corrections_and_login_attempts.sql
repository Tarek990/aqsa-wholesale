CREATE TABLE "login_attempts" (
	"key" text PRIMARY KEY NOT NULL,
	"fails" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "extra_discount" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "correction_reason" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "corrected_at" timestamp with time zone;
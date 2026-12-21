ALTER TYPE "public"."upload_kind" ADD VALUE 'product';--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "max_packs" integer;
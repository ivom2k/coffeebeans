ALTER TABLE "coffee_bean_origin" RENAME COLUMN "country_code" TO "origin_code";--> statement-breakpoint
ALTER TABLE "coffee_bean_origin" DROP CONSTRAINT "coffee_bean_origin_country_chk";--> statement-breakpoint
-- Added by hand: drizzle-kit 0.31 left out the type change, which its 0005 snapshot records,
-- because the same generate renamed the column. Without it a region's three digits don't fit.
ALTER TABLE "coffee_bean_origin" ALTER COLUMN "origin_code" SET DATA TYPE varchar(3);--> statement-breakpoint
ALTER TABLE "coffee_bean_origin" DROP CONSTRAINT "coffee_bean_origin_pkey";
--> statement-breakpoint
ALTER TABLE "coffee_bean_origin" ADD CONSTRAINT "coffee_bean_origin_pkey" PRIMARY KEY("coffee_bean_id","origin_code");--> statement-breakpoint
ALTER TABLE "coffee_bean_origin" ADD CONSTRAINT "coffee_bean_origin_code_chk" CHECK ("coffee_bean_origin"."origin_code" ~ '^([A-Z]{2}|[0-9]{3})$');
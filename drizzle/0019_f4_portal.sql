CREATE TABLE "ClientLegalContact" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp (3) NOT NULL,
	"residentId" text NOT NULL,
	"name" text NOT NULL,
	"organisation" text,
	"role" text NOT NULL,
	"phone" text,
	"email" text,
	"note" text,
	"status" "ClientFactStatus" DEFAULT 'PENDING' NOT NULL,
	"reviewedBy" text,
	"reviewedAt" timestamp (3),
	"staffNote" text,
	"directoryEntryId" text
);
--> statement-breakpoint
CREATE TABLE "ActivityInterest" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp (3) NOT NULL,
	"residentId" text NOT NULL,
	"activityId" text NOT NULL,
	"status" text NOT NULL,
	CONSTRAINT "ActivityInterest_status_check" CHECK ("status" IN ('GOING', 'INTERESTED'))
);
--> statement-breakpoint
CREATE TABLE "ActivityRecommendation" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"residentId" text NOT NULL,
	"activityId" text NOT NULL,
	"recommendedById" text
);
--> statement-breakpoint
ALTER TABLE "Resident" ADD COLUMN "interests" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "User" ADD COLUMN "bio" text;--> statement-breakpoint
ALTER TABLE "User" ADD COLUMN "languages" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "User" ADD COLUMN "reachability" text;--> statement-breakpoint
ALTER TABLE "CareerProfile" ADD COLUMN "shareWithHousemates" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "ClientLegalContact" ADD CONSTRAINT "ClientLegalContact_directoryEntryId_fkey" FOREIGN KEY ("directoryEntryId") REFERENCES "public"."DirectoryEntry"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ClientLegalContact" ADD CONSTRAINT "ClientLegalContact_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "public"."Resident"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ClientLegalContact" ADD CONSTRAINT "ClientLegalContact_reviewedBy_fkey" FOREIGN KEY ("reviewedBy") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ActivityInterest" ADD CONSTRAINT "ActivityInterest_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "public"."Resident"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ActivityInterest" ADD CONSTRAINT "ActivityInterest_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "public"."Activity"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ActivityRecommendation" ADD CONSTRAINT "ActivityRecommendation_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "public"."Resident"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ActivityRecommendation" ADD CONSTRAINT "ActivityRecommendation_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "public"."Activity"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ActivityRecommendation" ADD CONSTRAINT "ActivityRecommendation_recommendedById_fkey" FOREIGN KEY ("recommendedById") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "ClientLegalContact_residentId_idx" ON "ClientLegalContact" USING btree ("residentId");--> statement-breakpoint
CREATE INDEX "ClientLegalContact_status_idx" ON "ClientLegalContact" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "ActivityInterest_residentId_activityId_key" ON "ActivityInterest" USING btree ("residentId","activityId");--> statement-breakpoint
CREATE INDEX "ActivityInterest_activityId_idx" ON "ActivityInterest" USING btree ("activityId");--> statement-breakpoint
CREATE UNIQUE INDEX "ActivityRecommendation_residentId_activityId_key" ON "ActivityRecommendation" USING btree ("residentId","activityId");
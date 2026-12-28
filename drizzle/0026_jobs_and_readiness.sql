CREATE TYPE "public"."JobLeadStatus" AS ENUM('NEW', 'TAKEN', 'SKIPPED');--> statement-breakpoint
CREATE TABLE "JobLead" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"source" text NOT NULL,
	"externalId" text NOT NULL,
	"title" text NOT NULL,
	"organisation" text NOT NULL,
	"location" text,
	"url" text,
	"goneAt" timestamp (3),
	"status" "JobLeadStatus" DEFAULT 'NEW' NOT NULL,
	"decidedAt" timestamp (3),
	"decidedByUserId" text,
	"opportunityId" text,
	"isSimulated" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "WorkPreparation" (
	"residentId" text NOT NULL,
	"topic" text NOT NULL,
	"doneAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"byUserId" text,
	"note" text,
	CONSTRAINT "WorkPreparation_pkey" PRIMARY KEY("residentId","topic")
);
--> statement-breakpoint
ALTER TABLE "JobLead" ADD CONSTRAINT "JobLead_decidedByUserId_fkey" FOREIGN KEY ("decidedByUserId") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "JobLead" ADD CONSTRAINT "JobLead_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "public"."Opportunity"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "WorkPreparation" ADD CONSTRAINT "WorkPreparation_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "public"."Resident"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "WorkPreparation" ADD CONSTRAINT "WorkPreparation_byUserId_fkey" FOREIGN KEY ("byUserId") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "JobLead_source_externalId_key" ON "JobLead" USING btree ("source","externalId");--> statement-breakpoint
CREATE INDEX "JobLead_status_idx" ON "JobLead" USING btree ("status");
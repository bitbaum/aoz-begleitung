CREATE TABLE "GrowthEvent" (
	"id" text PRIMARY KEY NOT NULL,
	"at" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"prospectId" text NOT NULL,
	"kind" text NOT NULL,
	"data" jsonb,
	"actorId" text
);
--> statement-breakpoint
CREATE TABLE "GrowthProspect" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"organisation" text NOT NULL,
	"contactRole" text NOT NULL,
	"contactName" text,
	"email" text,
	"why" text
);
--> statement-breakpoint
ALTER TABLE "GrowthEvent" ADD CONSTRAINT "GrowthEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "GrowthEvent_prospectId_at_idx" ON "GrowthEvent" USING btree ("prospectId","at");
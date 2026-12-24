CREATE TABLE "PresentationLink" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"presentation" text NOT NULL,
	"recipient" text NOT NULL,
	"createdById" text,
	"isSimulated" boolean DEFAULT false NOT NULL,
	"revokedAt" timestamp (3),
	"openedCount" integer DEFAULT 0 NOT NULL,
	"lastOpenedAt" timestamp (3)
);
--> statement-breakpoint
CREATE TABLE "PresentationQuestion" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"linkId" text NOT NULL,
	"body" text NOT NULL,
	"email" text,
	"doneAt" timestamp (3),
	"reply" text,
	"repliedAt" timestamp (3)
);
--> statement-breakpoint
ALTER TABLE "PresentationLink" ADD CONSTRAINT "PresentationLink_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "PresentationQuestion" ADD CONSTRAINT "PresentationQuestion_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "public"."PresentationLink"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "PresentationLink_createdAt_idx" ON "PresentationLink" USING btree ("createdAt" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "PresentationQuestion_linkId_idx" ON "PresentationQuestion" USING btree ("linkId");
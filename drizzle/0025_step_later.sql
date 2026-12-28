CREATE TABLE "StaffStepLater" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"stepId" text NOT NULL,
	"until" timestamp (3) NOT NULL
);
--> statement-breakpoint
ALTER TABLE "StaffStepLater" ADD CONSTRAINT "StaffStepLater_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "StaffStepLater_userId_stepId_key" ON "StaffStepLater" USING btree ("userId","stepId");
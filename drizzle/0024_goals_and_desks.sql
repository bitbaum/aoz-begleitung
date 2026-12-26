CREATE TABLE "ClientGoal" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"residentId" text NOT NULL,
	"goal" text NOT NULL,
	"takenById" text,
	"takenAt" timestamp (3)
);
--> statement-breakpoint
DROP INDEX "MessageThread_residentId_key";--> statement-breakpoint
ALTER TABLE "MessageThread" ADD COLUMN "desk" text DEFAULT 'TEAM' NOT NULL;--> statement-breakpoint
ALTER TABLE "ClientGoal" ADD CONSTRAINT "ClientGoal_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "public"."Resident"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ClientGoal" ADD CONSTRAINT "ClientGoal_takenById_fkey" FOREIGN KEY ("takenById") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "ClientGoal_residentId_goal_key" ON "ClientGoal" USING btree ("residentId","goal");--> statement-breakpoint
CREATE UNIQUE INDEX "MessageThread_residentId_desk_key" ON "MessageThread" USING btree ("residentId","desk");
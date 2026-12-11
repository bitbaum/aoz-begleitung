CREATE TABLE "ChoreChange" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"taskId" text NOT NULL,
	"housingUnitId" text NOT NULL,
	"kind" text NOT NULL,
	"details" jsonb,
	"actorResidentId" text,
	"actorStaffId" text
);
--> statement-breakpoint
CREATE TABLE "ChoreOccurrence" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp (3) NOT NULL,
	"taskId" text NOT NULL,
	"housingUnitId" text NOT NULL,
	"windowStart" date NOT NULL,
	"dueDate" date NOT NULL,
	"status" text DEFAULT 'OPEN' NOT NULL,
	"assignedResidentId" text,
	"assignReason" jsonb,
	"exemptResidentIds" text[] DEFAULT ARRAY[]::TEXT[],
	"doneByResidentId" text,
	"completionId" text,
	"closedAt" timestamp (3)
);
--> statement-breakpoint
CREATE TABLE "ChorePause" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"residentId" text NOT NULL,
	"housingUnitId" text NOT NULL,
	"startsOn" date NOT NULL,
	"endsOn" date NOT NULL,
	"reason" text DEFAULT 'AWAY' NOT NULL,
	"createdByResidentId" text,
	"createdByStaffId" text,
	"cancelledAt" timestamp (3)
);
--> statement-breakpoint
ALTER TABLE "HouseholdTask" ADD COLUMN "frequency" jsonb;--> statement-breakpoint
ALTER TABLE "HouseholdTask" ADD COLUMN "excludedResidentIds" text[];--> statement-breakpoint
ALTER TABLE "HouseholdTask" ADD COLUMN "graceDays" integer;--> statement-breakpoint
ALTER TABLE "HouseholdTask" ADD COLUMN "archivedAt" timestamp (3);--> statement-breakpoint
ALTER TABLE "TaskRequest" ADD COLUMN "occurrenceId" text;--> statement-breakpoint
ALTER TABLE "ChoreChange" ADD CONSTRAINT "ChoreChange_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "public"."HouseholdTask"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ChoreChange" ADD CONSTRAINT "ChoreChange_housingUnitId_fkey" FOREIGN KEY ("housingUnitId") REFERENCES "public"."HousingUnit"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ChoreChange" ADD CONSTRAINT "ChoreChange_actorResidentId_fkey" FOREIGN KEY ("actorResidentId") REFERENCES "public"."Resident"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ChoreChange" ADD CONSTRAINT "ChoreChange_actorStaffId_fkey" FOREIGN KEY ("actorStaffId") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ChoreOccurrence" ADD CONSTRAINT "ChoreOccurrence_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "public"."HouseholdTask"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ChoreOccurrence" ADD CONSTRAINT "ChoreOccurrence_housingUnitId_fkey" FOREIGN KEY ("housingUnitId") REFERENCES "public"."HousingUnit"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ChoreOccurrence" ADD CONSTRAINT "ChoreOccurrence_assignedResidentId_fkey" FOREIGN KEY ("assignedResidentId") REFERENCES "public"."Resident"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ChoreOccurrence" ADD CONSTRAINT "ChoreOccurrence_doneByResidentId_fkey" FOREIGN KEY ("doneByResidentId") REFERENCES "public"."Resident"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ChoreOccurrence" ADD CONSTRAINT "ChoreOccurrence_completionId_fkey" FOREIGN KEY ("completionId") REFERENCES "public"."TaskCompletion"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ChorePause" ADD CONSTRAINT "ChorePause_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "public"."Resident"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ChorePause" ADD CONSTRAINT "ChorePause_housingUnitId_fkey" FOREIGN KEY ("housingUnitId") REFERENCES "public"."HousingUnit"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ChorePause" ADD CONSTRAINT "ChorePause_createdByResidentId_fkey" FOREIGN KEY ("createdByResidentId") REFERENCES "public"."Resident"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ChorePause" ADD CONSTRAINT "ChorePause_createdByStaffId_fkey" FOREIGN KEY ("createdByStaffId") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "ChoreChange_taskId_createdAt_idx" ON "ChoreChange" USING btree ("taskId","createdAt");--> statement-breakpoint
CREATE UNIQUE INDEX "ChoreOccurrence_taskId_dueDate_key" ON "ChoreOccurrence" USING btree ("taskId","dueDate");--> statement-breakpoint
CREATE INDEX "ChoreOccurrence_housingUnitId_status_idx" ON "ChoreOccurrence" USING btree ("housingUnitId","status");--> statement-breakpoint
CREATE INDEX "ChoreOccurrence_assignedResidentId_status_idx" ON "ChoreOccurrence" USING btree ("assignedResidentId","status");--> statement-breakpoint
CREATE INDEX "ChorePause_housingUnitId_idx" ON "ChorePause" USING btree ("housingUnitId");--> statement-breakpoint
CREATE INDEX "ChorePause_residentId_idx" ON "ChorePause" USING btree ("residentId");--> statement-breakpoint
ALTER TABLE "TaskRequest" ADD CONSTRAINT "TaskRequest_occurrenceId_fkey" FOREIGN KEY ("occurrenceId") REFERENCES "public"."ChoreOccurrence"("id") ON DELETE set null ON UPDATE cascade;
CREATE TABLE "ResidentLink" (
	"id" text PRIMARY KEY NOT NULL,
	"residentId" text NOT NULL,
	"linkedResidentId" text NOT NULL,
	"kind" text NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"createdById" text
);
--> statement-breakpoint
CREATE TABLE "TandemMessage" (
	"id" text PRIMARY KEY NOT NULL,
	"tandemId" text NOT NULL,
	"authorResidentId" text,
	"authorUserId" text,
	"body" text NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"readAt" timestamp (3),
	CONSTRAINT "TandemMessage_one_author" CHECK (("authorResidentId" IS NOT NULL) <> ("authorUserId" IS NOT NULL)),
	CONSTRAINT "TandemMessage_body_length" CHECK (char_length("body") <= 4000)
);
--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "ageRange" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "gender" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "familyStatus" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "sleepSchedule" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "noiseTolerance" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "cleanlinessPractice" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "guestTolerance" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "guestTolerance" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "socialStyle" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "conflictStyle" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "conflictStyle" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "smokingStatus" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "mobilityNeeds" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "medicalEquipment" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "medicalEquipment" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "petTolerance" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "petTolerance" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "sharedBathroom" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "sharedBathroom" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "sharedKitchen" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "sharedKitchen" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "privacyNeed" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "choresContribution" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "choresContribution" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "recyclingKnowledge" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "recyclingKnowledge" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "roomSharingStatus" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "roomSharingStatus" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "hasNightDisturbances" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "hasNightDisturbances" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "needsQuietEnvironment" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "needsQuietEnvironment" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "hasSleepEquipment" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "hasSleepEquipment" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "interpreterNeed" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "interpreterNeed" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "cleanlinessExpectation" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "cleanlinessExpectation" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "chaosTolerance" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "chaosTolerance" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "livingSkillsSupport" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "Resident" ALTER COLUMN "livingSkillsSupport" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "ResidentLink" ADD CONSTRAINT "ResidentLink_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "public"."Resident"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ResidentLink" ADD CONSTRAINT "ResidentLink_linkedResidentId_fkey" FOREIGN KEY ("linkedResidentId") REFERENCES "public"."Resident"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ResidentLink" ADD CONSTRAINT "ResidentLink_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "TandemMessage" ADD CONSTRAINT "TandemMessage_tandemId_fkey" FOREIGN KEY ("tandemId") REFERENCES "public"."Tandem"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "TandemMessage" ADD CONSTRAINT "TandemMessage_authorResidentId_fkey" FOREIGN KEY ("authorResidentId") REFERENCES "public"."Resident"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "TandemMessage" ADD CONSTRAINT "TandemMessage_authorUserId_fkey" FOREIGN KEY ("authorUserId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "ResidentLink_residentId_linkedResidentId_key" ON "ResidentLink" USING btree ("residentId","linkedResidentId");--> statement-breakpoint
CREATE INDEX "ResidentLink_linkedResidentId_idx" ON "ResidentLink" USING btree ("linkedResidentId");--> statement-breakpoint
CREATE INDEX "TandemMessage_tandemId_createdAt_idx" ON "TandemMessage" USING btree ("tandemId","createdAt");
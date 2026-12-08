CREATE TYPE "public"."MarketplaceReach" AS ENUM('UNIT', 'BUILDING', 'ORGANISATION');--> statement-breakpoint
CREATE TYPE "public"."ListingCorrectionStatus" AS ENUM('PENDING', 'CONFIRMED', 'DISMISSED');--> statement-breakpoint
CREATE TYPE "public"."TrialContinue" AS ENUM('YES', 'NO', 'UNSURE');--> statement-breakpoint
CREATE TYPE "public"."TrialMatch" AS ENUM('YES', 'PARTLY', 'NO');--> statement-breakpoint
CREATE TYPE "public"."TrialRespondent" AS ENUM('CLIENT', 'HOST');--> statement-breakpoint
CREATE TYPE "public"."CareerSupportLevel" AS ENUM('WITH_A_COACH', 'WITH_A_CHECK', 'ON_MY_OWN');--> statement-breakpoint
CREATE TYPE "public"."InspectionKind" AS ENUM('MOVE_OUT', 'MOVE_IN', 'PERIODIC_ELECTRICAL', 'PERIODIC_FIRE_SAFETY', 'PERIODIC_GENERAL', 'OTHER');--> statement-breakpoint
CREATE TYPE "public"."InspectionStatus" AS ENUM('TO_SCHEDULE', 'SCHEDULED', 'DONE', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."TandemParty" AS ENUM('CLIENT', 'VOLUNTEER', 'COORDINATOR');--> statement-breakpoint
CREATE TYPE "public"."TandemRequestStatus" AS ENUM('OPEN', 'PAIRED', 'WITHDRAWN');--> statement-breakpoint
CREATE TYPE "public"."TandemStatus" AS ENUM('PROPOSED', 'ACTIVE', 'ENDED');--> statement-breakpoint
CREATE TYPE "public"."TandemVolunteerStatus" AS ENUM('APPLIED', 'VETTED', 'ACTIVE', 'PAUSED', 'DECLINED');--> statement-breakpoint
ALTER TYPE "public"."ActivityCategory" ADD VALUE 'DIGITAL';--> statement-breakpoint
ALTER TYPE "public"."ActivityCost" ADD VALUE 'UNDER_10';--> statement-breakpoint
ALTER TYPE "public"."ActivityCost" ADD VALUE 'DISCOUNT_CARD';--> statement-breakpoint
ALTER TYPE "public"."LearningKind" ADD VALUE 'APPRENTICESHIP';--> statement-breakpoint
ALTER TYPE "public"."LearningKind" ADD VALUE 'OCCUPATION_PROGRAMME';--> statement-breakpoint
ALTER TYPE "public"."MarketplacePostKind" ADD VALUE 'SELL';--> statement-breakpoint
ALTER TYPE "public"."MarketplacePostKind" ADD VALUE 'SWAP';--> statement-breakpoint
ALTER TYPE "public"."OpportunityKind" ADD VALUE 'APPRENTICESHIP';--> statement-breakpoint
ALTER TYPE "public"."OpportunityKind" ADD VALUE 'OCCUPATION_PROGRAMME';--> statement-breakpoint
ALTER TYPE "public"."StaffRole" ADD VALUE 'INSPEKTION';--> statement-breakpoint
ALTER TYPE "public"."StaffRole" ADD VALUE 'TANDEM';--> statement-breakpoint
CREATE TABLE "NotificationDelivery" (
	"id" text PRIMARY KEY NOT NULL,
	"sentAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"subjectKind" text NOT NULL,
	"subjectId" text NOT NULL,
	"list" text NOT NULL,
	"periodKey" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "NotificationOptOut" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"subjectKind" text NOT NULL,
	"subjectId" text NOT NULL,
	"list" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ResidentClaimInvite" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"tokenHash" text NOT NULL,
	"residentId" text NOT NULL,
	"createdById" text,
	"expiresAt" timestamp (3) NOT NULL,
	"usedAt" timestamp (3),
	"revokedAt" timestamp (3)
);
--> statement-breakpoint
CREATE TABLE "ClientFoundListing" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"opportunityId" text NOT NULL,
	"residentId" text,
	"sourceUrl" text,
	"sourceText" text,
	"photo" "bytea",
	"photoMimeType" text,
	"aiDrafted" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ExternalApplication" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"residentId" text NOT NULL,
	"employer" text NOT NULL,
	"position" text,
	"appliedOn" date NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ListingCorrection" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"opportunityId" text NOT NULL,
	"checkInId" text,
	"text" text NOT NULL,
	"status" "ListingCorrectionStatus" DEFAULT 'PENDING' NOT NULL,
	"reviewedByUserId" text,
	"reviewedAt" timestamp (3)
);
--> statement-breakpoint
CREATE TABLE "PartnerLink" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"organisation" text NOT NULL,
	"tokenHash" text NOT NULL,
	"createdById" text,
	"revokedAt" timestamp (3),
	"lastUsedAt" timestamp (3)
);
--> statement-breakpoint
CREATE TABLE "PartnerListing" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"partnerLinkId" text NOT NULL,
	"opportunityId" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "TrialCheckIn" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"applicationId" text NOT NULL,
	"respondent" "TrialRespondent" NOT NULL,
	"matchesDescription" "TrialMatch" NOT NULL,
	"wantsToContinue" "TrialContinue" NOT NULL,
	"listingWrong" boolean DEFAULT false NOT NULL,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "CareerProfile" (
	"residentId" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp (3) NOT NULL,
	"headline" text,
	"summary" text,
	"goalTasks" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"goalRoles" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"skills" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"languages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"experience" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"education" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"drivingLicences" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"hoursPerWeek" integer,
	"availableFrom" date,
	"supportLevel" "CareerSupportLevel" DEFAULT 'WITH_A_COACH' NOT NULL,
	"shareWithCoaches" boolean DEFAULT true NOT NULL,
	"cvName" text,
	"cvEmail" text,
	"cvPhone" text,
	"cvPlace" text,
	"cvIncludePhoto" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Inspection" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp (3) NOT NULL,
	"housingUnitId" text NOT NULL,
	"spotId" text,
	"sourcePlacementId" text,
	"kind" "InspectionKind" NOT NULL,
	"status" "InspectionStatus" DEFAULT 'TO_SCHEDULE' NOT NULL,
	"templateId" text NOT NULL,
	"questions" jsonb NOT NULL,
	"scheduledFor" timestamp (3),
	"scheduledUntil" timestamp (3),
	"inspectorId" text,
	"scheduledById" text,
	"scheduledAt" timestamp (3),
	"residentsNotifiedAt" timestamp (3),
	"answers" jsonb,
	"summary" text,
	"completedAt" timestamp (3),
	"cancelledAt" timestamp (3),
	"cancelReason" text,
	"createdById" text
);
--> statement-breakpoint
CREATE TABLE "InspectionFinding" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"inspectionId" text NOT NULL,
	"description" text NOT NULL,
	"location" text,
	"needsRepair" boolean DEFAULT false NOT NULL,
	"category" text,
	"maintenanceRequestId" text
);
--> statement-breakpoint
CREATE TABLE "MoveInChecklistItem" (
	"id" text PRIMARY KEY NOT NULL,
	"placementId" text NOT NULL,
	"item" text NOT NULL,
	"doneAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"doneById" text
);
--> statement-breakpoint
CREATE TABLE "DirectoryEntry" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp (3) NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"address" text,
	"town" text,
	"phone" text,
	"email" text,
	"website" text,
	"openingHours" text,
	"languages" text[] DEFAULT '{}'::text[] NOT NULL,
	"attributes" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"staffNote" text,
	"active" boolean DEFAULT true NOT NULL,
	"createdByUserId" text,
	"updatedByUserId" text
);
--> statement-breakpoint
CREATE TABLE "PortalTourDismissal" (
	"residentId" text PRIMARY KEY NOT NULL,
	"dismissedAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Tandem" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp (3) NOT NULL,
	"requestId" text NOT NULL,
	"residentId" text NOT NULL,
	"volunteerId" text NOT NULL,
	"status" "TandemStatus" DEFAULT 'PROPOSED' NOT NULL,
	"proposedByUserId" text,
	"reasons" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"clientAgreedAt" timestamp (3),
	"volunteerAgreedAt" timestamp (3),
	"startsOn" date,
	"reviewOn" date,
	"endedAt" timestamp (3),
	"endedBy" "TandemParty",
	CONSTRAINT "Tandem_active_needs_both" CHECK ("status" <> 'ACTIVE' OR ("clientAgreedAt" IS NOT NULL AND "volunteerAgreedAt" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "TandemMeeting" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"tandemId" text NOT NULL,
	"metOn" date NOT NULL,
	"note" text NOT NULL,
	"loggedBy" "TandemParty" NOT NULL,
	CONSTRAINT "TandemMeeting_note_short" CHECK (char_length("note") <= 160)
);
--> statement-breakpoint
CREATE TABLE "TandemRequest" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp (3) NOT NULL,
	"residentId" text NOT NULL,
	"shownName" text NOT NULL,
	"wants" text[] DEFAULT '{}'::text[] NOT NULL,
	"languages" text[] DEFAULT '{}'::text[] NOT NULL,
	"availability" text[] DEFAULT '{}'::text[] NOT NULL,
	"area" text,
	"note" text,
	"status" "TandemRequestStatus" DEFAULT 'OPEN' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "TandemVolunteer" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp (3) NOT NULL,
	"firstName" text NOT NULL,
	"lastName" text NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"languages" text[] DEFAULT '{}'::text[] NOT NULL,
	"offers" text[] DEFAULT '{}'::text[] NOT NULL,
	"availability" text[] DEFAULT '{}'::text[] NOT NULL,
	"area" text,
	"offerDetail" text,
	"codeOfConductAcceptedAt" timestamp (3) NOT NULL,
	"status" "TandemVolunteerStatus" DEFAULT 'APPLIED' NOT NULL,
	"introTalkOn" date,
	"codeOfConductSignedOn" date,
	"checksDone" text[] DEFAULT '{}'::text[] NOT NULL,
	"vettedByUserId" text,
	"vettedAt" timestamp (3),
	"userId" text,
	"isSimulated" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "MarketplacePhoto" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"postId" text NOT NULL,
	"position" integer NOT NULL,
	"data" "bytea" NOT NULL,
	"mimeType" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "MarketplaceReport" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"postId" text NOT NULL,
	"reporterId" text NOT NULL,
	"reason" text NOT NULL,
	"note" text,
	"resolvedAt" timestamp (3),
	"resolvedById" text
);
--> statement-breakpoint
ALTER TABLE "Activity" ADD COLUMN "town" text;--> statement-breakpoint
ALTER TABLE "Activity" ADD COLUMN "languages" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "Activity" ADD COLUMN "discountCards" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "Activity" ADD COLUMN "suggestedByResidentId" text;--> statement-breakpoint
ALTER TABLE "ClientHealthContact" ADD COLUMN "directoryEntryId" text;--> statement-breakpoint
ALTER TABLE "ClientInsurance" ADD COLUMN "directoryEntryId" text;--> statement-breakpoint
ALTER TABLE "Complaint" ADD COLUMN "isSimulated" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "HousingUnit" ADD COLUMN "isSimulated" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "MarketplacePost" ADD COLUMN "priceChf" integer;--> statement-breakpoint
ALTER TABLE "MarketplacePost" ADD COLUMN "swapWish" text;--> statement-breakpoint
ALTER TABLE "MarketplacePost" ADD COLUMN "reach" "MarketplaceReach" DEFAULT 'ORGANISATION' NOT NULL;--> statement-breakpoint
ALTER TABLE "MarketplacePost" ADD COLUMN "claimContactNote" text;--> statement-breakpoint
ALTER TABLE "MarketplacePost" ADD COLUMN "expiresAt" timestamp (3) DEFAULT (CURRENT_TIMESTAMP + interval '30 days') NOT NULL;--> statement-breakpoint
ALTER TABLE "Opportunity" ADD COLUMN "programme" text;--> statement-breakpoint
ALTER TABLE "Opportunity" ADD COLUMN "typicalDay" text;--> statement-breakpoint
ALTER TABLE "Opportunity" ADD COLUMN "takenAt" timestamp (3);--> statement-breakpoint
ALTER TABLE "Opportunity" ADD COLUMN "directoryEntryId" text;--> statement-breakpoint
ALTER TABLE "OpportunityApplication" ADD COLUMN "endReason" text;--> statement-breakpoint
ALTER TABLE "Resident" ADD COLUMN "isSimulated" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "ResidentDocument" ADD COLUMN "uploadedByKind" "ResidentOrStaff" DEFAULT 'STAFF' NOT NULL;--> statement-breakpoint
ALTER TABLE "User" ADD COLUMN "isSimulated" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "ResidentClaimInvite" ADD CONSTRAINT "ResidentClaimInvite_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "public"."Resident"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ResidentClaimInvite" ADD CONSTRAINT "ResidentClaimInvite_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ClientFoundListing" ADD CONSTRAINT "ClientFoundListing_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "public"."Opportunity"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ClientFoundListing" ADD CONSTRAINT "ClientFoundListing_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "public"."Resident"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ExternalApplication" ADD CONSTRAINT "ExternalApplication_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "public"."Resident"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ListingCorrection" ADD CONSTRAINT "ListingCorrection_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "public"."Opportunity"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ListingCorrection" ADD CONSTRAINT "ListingCorrection_checkInId_fkey" FOREIGN KEY ("checkInId") REFERENCES "public"."TrialCheckIn"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ListingCorrection" ADD CONSTRAINT "ListingCorrection_reviewedByUserId_fkey" FOREIGN KEY ("reviewedByUserId") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "PartnerLink" ADD CONSTRAINT "PartnerLink_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "PartnerListing" ADD CONSTRAINT "PartnerListing_partnerLinkId_fkey" FOREIGN KEY ("partnerLinkId") REFERENCES "public"."PartnerLink"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "PartnerListing" ADD CONSTRAINT "PartnerListing_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "public"."Opportunity"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "TrialCheckIn" ADD CONSTRAINT "TrialCheckIn_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "public"."OpportunityApplication"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "CareerProfile" ADD CONSTRAINT "CareerProfile_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "public"."Resident"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Inspection" ADD CONSTRAINT "Inspection_housingUnitId_fkey" FOREIGN KEY ("housingUnitId") REFERENCES "public"."HousingUnit"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Inspection" ADD CONSTRAINT "Inspection_spotId_fkey" FOREIGN KEY ("spotId") REFERENCES "public"."PlacementSpot"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Inspection" ADD CONSTRAINT "Inspection_sourcePlacementId_fkey" FOREIGN KEY ("sourcePlacementId") REFERENCES "public"."Placement"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Inspection" ADD CONSTRAINT "Inspection_inspectorId_fkey" FOREIGN KEY ("inspectorId") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Inspection" ADD CONSTRAINT "Inspection_scheduledById_fkey" FOREIGN KEY ("scheduledById") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Inspection" ADD CONSTRAINT "Inspection_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "InspectionFinding" ADD CONSTRAINT "InspectionFinding_inspectionId_fkey" FOREIGN KEY ("inspectionId") REFERENCES "public"."Inspection"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "InspectionFinding" ADD CONSTRAINT "InspectionFinding_maintenanceRequestId_fkey" FOREIGN KEY ("maintenanceRequestId") REFERENCES "public"."MaintenanceRequest"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "MoveInChecklistItem" ADD CONSTRAINT "MoveInChecklistItem_placementId_fkey" FOREIGN KEY ("placementId") REFERENCES "public"."Placement"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "MoveInChecklistItem" ADD CONSTRAINT "MoveInChecklistItem_doneById_fkey" FOREIGN KEY ("doneById") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "DirectoryEntry" ADD CONSTRAINT "DirectoryEntry_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "DirectoryEntry" ADD CONSTRAINT "DirectoryEntry_updatedByUserId_fkey" FOREIGN KEY ("updatedByUserId") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "PortalTourDismissal" ADD CONSTRAINT "PortalTourDismissal_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "public"."Resident"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Tandem" ADD CONSTRAINT "Tandem_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "public"."TandemRequest"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Tandem" ADD CONSTRAINT "Tandem_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "public"."Resident"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Tandem" ADD CONSTRAINT "Tandem_volunteerId_fkey" FOREIGN KEY ("volunteerId") REFERENCES "public"."TandemVolunteer"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Tandem" ADD CONSTRAINT "Tandem_proposedByUserId_fkey" FOREIGN KEY ("proposedByUserId") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "TandemMeeting" ADD CONSTRAINT "TandemMeeting_tandemId_fkey" FOREIGN KEY ("tandemId") REFERENCES "public"."Tandem"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "TandemRequest" ADD CONSTRAINT "TandemRequest_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "public"."Resident"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "TandemVolunteer" ADD CONSTRAINT "TandemVolunteer_vettedByUserId_fkey" FOREIGN KEY ("vettedByUserId") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "TandemVolunteer" ADD CONSTRAINT "TandemVolunteer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "MarketplacePhoto" ADD CONSTRAINT "MarketplacePhoto_postId_fkey" FOREIGN KEY ("postId") REFERENCES "public"."MarketplacePost"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "MarketplaceReport" ADD CONSTRAINT "MarketplaceReport_postId_fkey" FOREIGN KEY ("postId") REFERENCES "public"."MarketplacePost"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "MarketplaceReport" ADD CONSTRAINT "MarketplaceReport_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "public"."Resident"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "MarketplaceReport" ADD CONSTRAINT "MarketplaceReport_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "NotificationDelivery_subject_period_key" ON "NotificationDelivery" USING btree ("subjectKind","subjectId","list","periodKey");--> statement-breakpoint
CREATE UNIQUE INDEX "NotificationOptOut_subject_list_key" ON "NotificationOptOut" USING btree ("subjectKind","subjectId","list");--> statement-breakpoint
CREATE UNIQUE INDEX "ResidentClaimInvite_tokenHash_key" ON "ResidentClaimInvite" USING btree ("tokenHash");--> statement-breakpoint
CREATE INDEX "ResidentClaimInvite_residentId_idx" ON "ResidentClaimInvite" USING btree ("residentId");--> statement-breakpoint
CREATE UNIQUE INDEX "ClientFoundListing_opportunityId_key" ON "ClientFoundListing" USING btree ("opportunityId");--> statement-breakpoint
CREATE INDEX "ClientFoundListing_residentId_idx" ON "ClientFoundListing" USING btree ("residentId");--> statement-breakpoint
CREATE INDEX "ExternalApplication_residentId_idx" ON "ExternalApplication" USING btree ("residentId");--> statement-breakpoint
CREATE INDEX "ListingCorrection_opportunityId_status_idx" ON "ListingCorrection" USING btree ("opportunityId","status");--> statement-breakpoint
CREATE UNIQUE INDEX "PartnerLink_tokenHash_key" ON "PartnerLink" USING btree ("tokenHash");--> statement-breakpoint
CREATE UNIQUE INDEX "PartnerListing_opportunityId_key" ON "PartnerListing" USING btree ("opportunityId");--> statement-breakpoint
CREATE INDEX "PartnerListing_partnerLinkId_idx" ON "PartnerListing" USING btree ("partnerLinkId");--> statement-breakpoint
CREATE UNIQUE INDEX "TrialCheckIn_applicationId_respondent_key" ON "TrialCheckIn" USING btree ("applicationId","respondent");--> statement-breakpoint
CREATE INDEX "Inspection_status_idx" ON "Inspection" USING btree ("status");--> statement-breakpoint
CREATE INDEX "Inspection_housingUnitId_idx" ON "Inspection" USING btree ("housingUnitId");--> statement-breakpoint
CREATE INDEX "Inspection_inspectorId_idx" ON "Inspection" USING btree ("inspectorId");--> statement-breakpoint
CREATE UNIQUE INDEX "Inspection_sourcePlacementId_kind_key" ON "Inspection" USING btree ("sourcePlacementId","kind");--> statement-breakpoint
CREATE INDEX "InspectionFinding_inspectionId_idx" ON "InspectionFinding" USING btree ("inspectionId");--> statement-breakpoint
CREATE UNIQUE INDEX "MoveInChecklistItem_placementId_item_key" ON "MoveInChecklistItem" USING btree ("placementId","item");--> statement-breakpoint
CREATE INDEX "DirectoryEntry_kind_idx" ON "DirectoryEntry" USING btree ("kind");--> statement-breakpoint
CREATE INDEX "DirectoryEntry_active_idx" ON "DirectoryEntry" USING btree ("active");--> statement-breakpoint
CREATE INDEX "Tandem_residentId_idx" ON "Tandem" USING btree ("residentId");--> statement-breakpoint
CREATE INDEX "Tandem_volunteerId_idx" ON "Tandem" USING btree ("volunteerId");--> statement-breakpoint
CREATE INDEX "Tandem_status_idx" ON "Tandem" USING btree ("status");--> statement-breakpoint
CREATE INDEX "TandemMeeting_tandemId_idx" ON "TandemMeeting" USING btree ("tandemId");--> statement-breakpoint
CREATE INDEX "TandemRequest_residentId_idx" ON "TandemRequest" USING btree ("residentId");--> statement-breakpoint
CREATE INDEX "TandemRequest_status_idx" ON "TandemRequest" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "TandemVolunteer_email_key" ON "TandemVolunteer" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "TandemVolunteer_userId_key" ON "TandemVolunteer" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "TandemVolunteer_status_idx" ON "TandemVolunteer" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "MarketplacePhoto_postId_position_key" ON "MarketplacePhoto" USING btree ("postId","position");--> statement-breakpoint
CREATE UNIQUE INDEX "MarketplaceReport_postId_reporterId_key" ON "MarketplaceReport" USING btree ("postId","reporterId");--> statement-breakpoint
CREATE INDEX "MarketplaceReport_resolvedAt_idx" ON "MarketplaceReport" USING btree ("resolvedAt" NULLS FIRST);--> statement-breakpoint
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_suggestedByResidentId_fkey" FOREIGN KEY ("suggestedByResidentId") REFERENCES "public"."Resident"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ClientHealthContact" ADD CONSTRAINT "ClientHealthContact_directoryEntryId_fkey" FOREIGN KEY ("directoryEntryId") REFERENCES "public"."DirectoryEntry"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ClientInsurance" ADD CONSTRAINT "ClientInsurance_directoryEntryId_fkey" FOREIGN KEY ("directoryEntryId") REFERENCES "public"."DirectoryEntry"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Opportunity" ADD CONSTRAINT "Opportunity_directoryEntryId_fkey" FOREIGN KEY ("directoryEntryId") REFERENCES "public"."DirectoryEntry"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "MarketplacePost" ADD CONSTRAINT "MarketplacePost_price_only_on_sale" CHECK ("priceChf" IS NULL OR ("kind"::text = 'SELL' AND "priceChf" BETWEEN 0 AND 500));
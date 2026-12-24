CREATE TABLE "ClientNotice" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"residentId" text NOT NULL,
	"kind" text NOT NULL,
	"subjectId" text NOT NULL,
	"seenAt" timestamp (3)
);
--> statement-breakpoint
CREATE TABLE "TandemCheckIn" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"tandemId" text NOT NULL,
	"party" "TandemParty" NOT NULL,
	"answer" text NOT NULL,
	"handledAt" timestamp (3),
	CONSTRAINT "TandemCheckIn_answer_known" CHECK ("answer" IN ('GOOD', 'OKAY', 'TALK'))
);
--> statement-breakpoint
CREATE TABLE "TandemPlan" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"tandemId" text NOT NULL,
	"startsAt" timestamp (3) NOT NULL,
	"place" text NOT NULL,
	"proposedBy" "TandemParty" NOT NULL,
	"confirmedAt" timestamp (3),
	"closedAt" timestamp (3),
	CONSTRAINT "TandemPlan_place_short" CHECK (char_length("place") <= 120)
);
--> statement-breakpoint
ALTER TABLE "MessageThread" ADD COLUMN "settledAt" timestamp (3);--> statement-breakpoint
ALTER TABLE "Tandem" ADD COLUMN "focus" text;--> statement-breakpoint
ALTER TABLE "ClientNotice" ADD CONSTRAINT "ClientNotice_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "public"."Resident"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "TandemCheckIn" ADD CONSTRAINT "TandemCheckIn_tandemId_fkey" FOREIGN KEY ("tandemId") REFERENCES "public"."Tandem"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "TandemPlan" ADD CONSTRAINT "TandemPlan_tandemId_fkey" FOREIGN KEY ("tandemId") REFERENCES "public"."Tandem"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "ClientNotice_residentId_kind_subjectId_key" ON "ClientNotice" USING btree ("residentId","kind","subjectId");--> statement-breakpoint
CREATE INDEX "TandemCheckIn_tandemId_idx" ON "TandemCheckIn" USING btree ("tandemId");--> statement-breakpoint
CREATE UNIQUE INDEX "TandemPlan_one_open_key" ON "TandemPlan" USING btree ("tandemId") WHERE "closedAt" IS NULL;
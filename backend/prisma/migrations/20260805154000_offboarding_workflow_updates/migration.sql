-- New exit checklist & expat offboarding fields
ALTER TABLE "EmployeeDiscontinuation"
    ADD COLUMN "isEpfClaimSubmitted" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "returnTravelDate" TIMESTAMP(3),
    ADD COLUMN "isPassportCollected" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "passportCollectedDate" TIMESTAMP(3);

-- CreateEnum
CREATE TYPE "EmploymentStatus" AS ENUM ('PROBATION', 'CONFIRMED', 'PIP');

-- AlterTable
ALTER TABLE "Candidate" ADD COLUMN     "activeCarder" BOOLEAN DEFAULT false;

-- CreateTable
CREATE TABLE "Employee" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "employeeId" TEXT,
    "employeeNo" TEXT,
    "hrNo" TEXT,
    "positionAppliedFor" TEXT NOT NULL,
    "howDidYouHear" TEXT,
    "employmentStatus" "EmploymentStatus" NOT NULL DEFAULT 'PROBATION',
    "fullName" TEXT NOT NULL,
    "nameWithInitials" TEXT NOT NULL,
    "calledName" TEXT NOT NULL,
    "dateOfBirth" TIMESTAMP(3) NOT NULL,
    "placeOfBirth" TEXT NOT NULL,
    "gender" "Gender" NOT NULL,
    "maritalStatus" "MaritalStatus" NOT NULL,
    "religion" "Religion",
    "nationality" TEXT NOT NULL,
    "nicOrPassport" TEXT NOT NULL,
    "isPassport" BOOLEAN NOT NULL DEFAULT false,
    "tinNumber" TEXT NOT NULL,
    "contactNumber" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "permanentAddress" TEXT NOT NULL,
    "residentialAddress" TEXT NOT NULL,
    "countryOfResidence" TEXT NOT NULL,
    "province" TEXT NOT NULL,
    "isExpat" BOOLEAN NOT NULL DEFAULT false,
    "entryType" "EntryType",
    "activeCarder" BOOLEAN DEFAULT false,
    "divisionCode" TEXT NOT NULL,
    "subdivisionCode" TEXT,
    "departmentId" TEXT NOT NULL,
    "designationId" TEXT NOT NULL,
    "grade" TEXT NOT NULL,
    "employmentType" "EmploymentType" NOT NULL,
    "commencementDate" TIMESTAMP(3) NOT NULL,
    "contractEndDate" TIMESTAMP(3) NOT NULL,
    "probationPeriod" TEXT NOT NULL,
    "shiftTime" TEXT NOT NULL,
    "workLocation" TEXT NOT NULL,
    "workEmail" TEXT,
    "basicSalary" TEXT NOT NULL,
    "epfEtfDeduction" TEXT,
    "otherAllowance" TEXT,
    "currencyType" TEXT NOT NULL DEFAULT 'USD',
    "bankName" TEXT,
    "bankAccountNumber" TEXT,
    "accountHolderName" TEXT,
    "bankBranch" TEXT,
    "bankCode" TEXT,
    "branchCode" TEXT,
    "swiftCode" TEXT,
    "currentCompanyName" TEXT,
    "currentHeadOrSupervisor" TEXT,
    "currentEmploymentPeriod" TEXT,
    "currentTelephoneNumber" TEXT,
    "currentPositionHeld" TEXT,
    "currentSalaryDrawn" TEXT,
    "currentReasonOfLeaving" TEXT,
    "physicalDisability" TEXT NOT NULL,
    "majorIllnesses" TEXT NOT NULL,
    "pcbDateOfAppointment" TIMESTAMP(3),
    "pcbPosition" TEXT,
    "pcbDivision" TEXT,
    "policeClearanceCertificate" BOOLEAN,
    "nicOrPassportDoc" BOOLEAN,
    "divisionErMarkJoined" BOOLEAN NOT NULL DEFAULT false,
    "onBoardingReviewerConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "requestNumber" TEXT,
    "isLeVisaIssued" BOOLEAN DEFAULT false,
    "isEntryVisaIssued" BOOLEAN DEFAULT false,
    "hasPoeaApproval" BOOLEAN DEFAULT false,
    "pcecReferenceNumber" TEXT,
    "isPcecCleared" BOOLEAN DEFAULT false,
    "isPassportHandOvered" BOOLEAN DEFAULT false,
    "isPassportCollected" BOOLEAN DEFAULT false,
    "isHcuCleared" BOOLEAN DEFAULT false,
    "hcuAppointmentConfirm" BOOLEAN DEFAULT false,
    "flightNumber" TEXT,
    "departureDateTime" TIMESTAMP(3),
    "arrivalDateTime" TIMESTAMP(3),
    "departureLocation" TEXT,
    "arrivalLocation" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Employee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeAllowance" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "allowanceType" TEXT NOT NULL,
    "amount" TEXT NOT NULL,
    "currencyType" TEXT NOT NULL DEFAULT 'USD',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeAllowance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeVariablePay" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "variableType" "VariablePayType" NOT NULL,
    "amount" TEXT NOT NULL,
    "currencyType" TEXT NOT NULL DEFAULT 'USD',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeVariablePay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeVisaImmigration" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "relationWithCandidate" "RelationWithCandidate",
    "departureCountry" TEXT,
    "gender" "Gender",
    "dateOfBirth" TIMESTAMP(3),
    "passportNumber" TEXT NOT NULL,
    "passportPlaceIssued" TEXT NOT NULL,
    "passportDateIssued" TIMESTAMP(3) NOT NULL,
    "passportDateExpiry" TIMESTAMP(3) NOT NULL,
    "passportNationality" TEXT NOT NULL,
    "passportFullName" TEXT NOT NULL,
    "passportComments" TEXT,
    "naturalizationDate" TIMESTAMP(3),
    "naturalizationPlace" TEXT,
    "formerNationality" TEXT,
    "applicantHeight" INTEGER,
    "identificationMarks" TEXT,
    "landingEndorsementType" "LandingEndorsementType",
    "landingEndorsementIssuedDate" TIMESTAMP(3),
    "landingEndorsementReissuedDate" TIMESTAMP(3),
    "entryVisaIssuedDate" TIMESTAMP(3),
    "entryVisaReissuedDate" TIMESTAMP(3),
    "poeaClearanceDate" TIMESTAMP(3),
    "arrivalDateToSriLanka" TIMESTAMP(3),
    "healthCheckAppointment" TIMESTAMP(3),
    "healthCheckAppointmentTime" TEXT,
    "healthCheckResultStatus" "HealthCheckStatus",
    "residenceVisaApplicationType" "ResidenceVisaApplicationType",
    "residenceVisaIssuedDate" TIMESTAMP(3),
    "residenceVisaValidityPeriod" TEXT,
    "residenceVisaExpiryDate" TIMESTAMP(3),
    "residenceVisaNumber" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeVisaImmigration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeePreviousPassport" (
    "id" TEXT NOT NULL,
    "visaImmigrationId" TEXT NOT NULL,
    "passportNumber" TEXT NOT NULL,
    "dateIssued" TIMESTAMP(3) NOT NULL,
    "dateExpiry" TIMESTAMP(3) NOT NULL,
    "placeIssued" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeePreviousPassport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeePreviousResidenceVisa" (
    "id" TEXT NOT NULL,
    "visaImmigrationId" TEXT NOT NULL,
    "visaNumber" TEXT NOT NULL,
    "issuedDate" TIMESTAMP(3) NOT NULL,
    "expiryDate" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeePreviousResidenceVisa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeEmergencyContact" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "emergencyContactName" TEXT,
    "emergencyRelationship" TEXT,
    "emergencyAddress" TEXT,
    "emergencyEmail" TEXT,
    "emergencyOfficeNo" TEXT,
    "emergencyMobileNo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeEmergencyContact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeLanguageSkill" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "speak" "SkillLevel",
    "speakLevel" "ProficiencyLevel",
    "read" "SkillLevel",
    "readLevel" "ProficiencyLevel",
    "write" "SkillLevel",
    "writeLevel" "ProficiencyLevel",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeLanguageSkill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeComputerSkill" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "skillName" TEXT NOT NULL,
    "proficiency" "SkillLevel" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeComputerSkill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeePreviousEmployment" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "employmentPeriod" TEXT NOT NULL,
    "reasonOfLeaving" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeePreviousEmployment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeEducation" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "educationType" "EducationLevel" NOT NULL,
    "institution" TEXT NOT NULL,
    "yearFrom" TIMESTAMP(3) NOT NULL,
    "yearTo" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeEducation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeePersonalReference" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "designation" TEXT NOT NULL,
    "contactNo" TEXT NOT NULL,
    "emailAddress" TEXT,
    "isFormerEmployer" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeePersonalReference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeDocument" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "documentType" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileKey" TEXT NOT NULL,
    "fileSize" INTEGER,
    "mimeType" TEXT,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,

    CONSTRAINT "EmployeeDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Employee_candidateId_key" ON "Employee"("candidateId");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_employeeId_key" ON "Employee"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_employeeNo_key" ON "Employee"("employeeNo");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_nicOrPassport_key" ON "Employee"("nicOrPassport");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_tinNumber_key" ON "Employee"("tinNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_contactNumber_key" ON "Employee"("contactNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_email_key" ON "Employee"("email");

-- CreateIndex
CREATE INDEX "Employee_employeeId_idx" ON "Employee"("employeeId");

-- CreateIndex
CREATE INDEX "Employee_email_idx" ON "Employee"("email");

-- CreateIndex
CREATE INDEX "Employee_nicOrPassport_idx" ON "Employee"("nicOrPassport");

-- CreateIndex
CREATE INDEX "Employee_divisionCode_subdivisionCode_idx" ON "Employee"("divisionCode", "subdivisionCode");

-- CreateIndex
CREATE INDEX "Employee_divisionCode_idx" ON "Employee"("divisionCode");

-- CreateIndex
CREATE INDEX "Employee_subdivisionCode_idx" ON "Employee"("subdivisionCode");

-- CreateIndex
CREATE INDEX "EmployeeAllowance_employeeId_idx" ON "EmployeeAllowance"("employeeId");

-- CreateIndex
CREATE INDEX "EmployeeVariablePay_employeeId_idx" ON "EmployeeVariablePay"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeVisaImmigration_passportNumber_key" ON "EmployeeVisaImmigration"("passportNumber");

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeVisaImmigration_residenceVisaNumber_key" ON "EmployeeVisaImmigration"("residenceVisaNumber");

-- CreateIndex
CREATE INDEX "EmployeePreviousPassport_visaImmigrationId_idx" ON "EmployeePreviousPassport"("visaImmigrationId");

-- CreateIndex
CREATE INDEX "EmployeePreviousResidenceVisa_visaImmigrationId_idx" ON "EmployeePreviousResidenceVisa"("visaImmigrationId");

-- CreateIndex
CREATE INDEX "EmployeeEmergencyContact_employeeId_idx" ON "EmployeeEmergencyContact"("employeeId");

-- CreateIndex
CREATE INDEX "EmployeeLanguageSkill_employeeId_idx" ON "EmployeeLanguageSkill"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeLanguageSkill_employeeId_language_key" ON "EmployeeLanguageSkill"("employeeId", "language");

-- CreateIndex
CREATE INDEX "EmployeeComputerSkill_employeeId_idx" ON "EmployeeComputerSkill"("employeeId");

-- CreateIndex
CREATE INDEX "EmployeePreviousEmployment_employeeId_idx" ON "EmployeePreviousEmployment"("employeeId");

-- CreateIndex
CREATE INDEX "EmployeeEducation_employeeId_idx" ON "EmployeeEducation"("employeeId");

-- CreateIndex
CREATE INDEX "EmployeePersonalReference_employeeId_idx" ON "EmployeePersonalReference"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeDocument_fileKey_key" ON "EmployeeDocument"("fileKey");

-- CreateIndex
CREATE INDEX "EmployeeDocument_employeeId_idx" ON "EmployeeDocument"("employeeId");

-- CreateIndex
CREATE INDEX "EmployeeDocument_documentType_idx" ON "EmployeeDocument"("documentType");

-- CreateIndex
CREATE INDEX "EmployeeDocument_employeeId_documentType_idx" ON "EmployeeDocument"("employeeId", "documentType");

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_designationId_fkey" FOREIGN KEY ("designationId") REFERENCES "Designation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeAllowance" ADD CONSTRAINT "EmployeeAllowance_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeVariablePay" ADD CONSTRAINT "EmployeeVariablePay_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeVisaImmigration" ADD CONSTRAINT "EmployeeVisaImmigration_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeePreviousPassport" ADD CONSTRAINT "EmployeePreviousPassport_visaImmigrationId_fkey" FOREIGN KEY ("visaImmigrationId") REFERENCES "EmployeeVisaImmigration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeePreviousResidenceVisa" ADD CONSTRAINT "EmployeePreviousResidenceVisa_visaImmigrationId_fkey" FOREIGN KEY ("visaImmigrationId") REFERENCES "EmployeeVisaImmigration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeEmergencyContact" ADD CONSTRAINT "EmployeeEmergencyContact_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeLanguageSkill" ADD CONSTRAINT "EmployeeLanguageSkill_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeComputerSkill" ADD CONSTRAINT "EmployeeComputerSkill_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeePreviousEmployment" ADD CONSTRAINT "EmployeePreviousEmployment_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeEducation" ADD CONSTRAINT "EmployeeEducation_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeePersonalReference" ADD CONSTRAINT "EmployeePersonalReference_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeDocument" ADD CONSTRAINT "EmployeeDocument_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateEnum
CREATE TYPE "EmployeeStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'TERMINATED', 'ONBOARDING');

-- CreateEnum
CREATE TYPE "VisaStatus" AS ENUM ('NOT_REQUIRED', 'PENDING', 'ACTIVE', 'EXPIRED');

-- CreateTable
CREATE TABLE "CentralEmployee" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT,
    "employeeNo" TEXT,
    "hrNo" TEXT,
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
    "departmentId" TEXT NOT NULL,
    "designationId" TEXT NOT NULL,
    "grade" TEXT NOT NULL,
    "employmentType" "EmploymentType" NOT NULL,
    "commencementDate" TIMESTAMP(3) NOT NULL,
    "contractEndDate" TIMESTAMP(3),
    "probationPeriod" TEXT,
    "shiftTime" TEXT NOT NULL,
    "workLocation" TEXT NOT NULL,
    "workEmail" TEXT,
    "basicSalary" DECIMAL(65,30) NOT NULL,
    "epfEtfDeduction" DECIMAL(65,30),
    "otherAllowance" DECIMAL(65,30),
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
    "physicalDisability" TEXT,
    "majorIllnesses" TEXT,
    "pcbDateOfAppointment" TIMESTAMP(3),
    "pcbPosition" TEXT,
    "pcbDivision" TEXT,
    "employeeStatus" "EmployeeStatus" NOT NULL DEFAULT 'ONBOARDING',
    "visaStatus" "VisaStatus" NOT NULL DEFAULT 'NOT_REQUIRED',
    "visaExpiryDate" TIMESTAMP(3),
    "joinedAt" TIMESTAMP(3),
    "exitedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CentralEmployee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CentralEmployeeAllowance" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "allowanceType" TEXT NOT NULL,
    "amount" DECIMAL(65,30) NOT NULL,
    "currencyType" TEXT NOT NULL DEFAULT 'USD',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CentralEmployeeAllowance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CentralEmployeeVariablePay" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "variableType" "VariablePayType" NOT NULL,
    "amount" DECIMAL(65,30) NOT NULL,
    "currencyType" TEXT NOT NULL DEFAULT 'USD',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CentralEmployeeVariablePay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CentralEmployeeVisaImmigration" (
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

    CONSTRAINT "CentralEmployeeVisaImmigration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CentralEmployeePreviousPassport" (
    "id" TEXT NOT NULL,
    "visaImmigrationId" TEXT NOT NULL,
    "passportNumber" TEXT NOT NULL,
    "dateIssued" TIMESTAMP(3) NOT NULL,
    "dateExpiry" TIMESTAMP(3) NOT NULL,
    "placeIssued" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CentralEmployeePreviousPassport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CentralEmployeePreviousResidenceVisa" (
    "id" TEXT NOT NULL,
    "visaImmigrationId" TEXT NOT NULL,
    "visaNumber" TEXT NOT NULL,
    "issuedDate" TIMESTAMP(3) NOT NULL,
    "expiryDate" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CentralEmployeePreviousResidenceVisa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CentralEmployeeEmergencyContact" (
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

    CONSTRAINT "CentralEmployeeEmergencyContact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CentralEmployeeLanguageSkill" (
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

    CONSTRAINT "CentralEmployeeLanguageSkill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CentralEmployeeComputerSkill" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "skillName" TEXT NOT NULL,
    "proficiency" "SkillLevel" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CentralEmployeeComputerSkill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CentralEmployeePreviousEmployment" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "employmentPeriod" TEXT NOT NULL,
    "reasonOfLeaving" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CentralEmployeePreviousEmployment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CentralEmployeeEducation" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "educationType" "EducationLevel" NOT NULL,
    "institution" TEXT NOT NULL,
    "yearFrom" TIMESTAMP(3) NOT NULL,
    "yearTo" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CentralEmployeeEducation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CentralEmployeePersonalReference" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "designation" TEXT NOT NULL,
    "contactNo" TEXT NOT NULL,
    "emailAddress" TEXT,
    "isFormerEmployer" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CentralEmployeePersonalReference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CentralEmployeeDocument" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "documentType" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileKey" TEXT NOT NULL,
    "fileSize" INTEGER,
    "mimeType" TEXT,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,

    CONSTRAINT "CentralEmployeeDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CentralEmployee_employeeId_key" ON "CentralEmployee"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "CentralEmployee_employeeNo_key" ON "CentralEmployee"("employeeNo");

-- CreateIndex
CREATE UNIQUE INDEX "CentralEmployee_nicOrPassport_key" ON "CentralEmployee"("nicOrPassport");

-- CreateIndex
CREATE UNIQUE INDEX "CentralEmployee_tinNumber_key" ON "CentralEmployee"("tinNumber");

-- CreateIndex
CREATE UNIQUE INDEX "CentralEmployee_contactNumber_key" ON "CentralEmployee"("contactNumber");

-- CreateIndex
CREATE UNIQUE INDEX "CentralEmployee_email_key" ON "CentralEmployee"("email");

-- CreateIndex
CREATE INDEX "CentralEmployee_employeeId_idx" ON "CentralEmployee"("employeeId");

-- CreateIndex
CREATE INDEX "CentralEmployee_email_idx" ON "CentralEmployee"("email");

-- CreateIndex
CREATE INDEX "CentralEmployee_nicOrPassport_idx" ON "CentralEmployee"("nicOrPassport");

-- CreateIndex
CREATE INDEX "CentralEmployeeAllowance_employeeId_idx" ON "CentralEmployeeAllowance"("employeeId");

-- CreateIndex
CREATE INDEX "CentralEmployeeVariablePay_employeeId_idx" ON "CentralEmployeeVariablePay"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "CentralEmployeeVisaImmigration_passportNumber_key" ON "CentralEmployeeVisaImmigration"("passportNumber");

-- CreateIndex
CREATE UNIQUE INDEX "CentralEmployeeVisaImmigration_residenceVisaNumber_key" ON "CentralEmployeeVisaImmigration"("residenceVisaNumber");

-- CreateIndex
CREATE INDEX "CentralEmployeeVisaImmigration_employeeId_idx" ON "CentralEmployeeVisaImmigration"("employeeId");

-- CreateIndex
CREATE INDEX "CentralEmployeePreviousPassport_visaImmigrationId_idx" ON "CentralEmployeePreviousPassport"("visaImmigrationId");

-- CreateIndex
CREATE INDEX "CentralEmployeePreviousResidenceVisa_visaImmigrationId_idx" ON "CentralEmployeePreviousResidenceVisa"("visaImmigrationId");

-- CreateIndex
CREATE INDEX "CentralEmployeeEmergencyContact_employeeId_idx" ON "CentralEmployeeEmergencyContact"("employeeId");

-- CreateIndex
CREATE INDEX "CentralEmployeeLanguageSkill_employeeId_idx" ON "CentralEmployeeLanguageSkill"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "CentralEmployeeLanguageSkill_employeeId_language_key" ON "CentralEmployeeLanguageSkill"("employeeId", "language");

-- CreateIndex
CREATE INDEX "CentralEmployeeComputerSkill_employeeId_idx" ON "CentralEmployeeComputerSkill"("employeeId");

-- CreateIndex
CREATE INDEX "CentralEmployeePreviousEmployment_employeeId_idx" ON "CentralEmployeePreviousEmployment"("employeeId");

-- CreateIndex
CREATE INDEX "CentralEmployeeEducation_employeeId_idx" ON "CentralEmployeeEducation"("employeeId");

-- CreateIndex
CREATE INDEX "CentralEmployeePersonalReference_employeeId_idx" ON "CentralEmployeePersonalReference"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "CentralEmployeeDocument_fileKey_key" ON "CentralEmployeeDocument"("fileKey");

-- CreateIndex
CREATE INDEX "CentralEmployeeDocument_employeeId_idx" ON "CentralEmployeeDocument"("employeeId");

-- CreateIndex
CREATE INDEX "CentralEmployeeDocument_documentType_idx" ON "CentralEmployeeDocument"("documentType");

-- CreateIndex
CREATE INDEX "CentralEmployeeDocument_employeeId_documentType_idx" ON "CentralEmployeeDocument"("employeeId", "documentType");

-- AddForeignKey
ALTER TABLE "CentralEmployee" ADD CONSTRAINT "CentralEmployee_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CentralEmployee" ADD CONSTRAINT "CentralEmployee_designationId_fkey" FOREIGN KEY ("designationId") REFERENCES "Designation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CentralEmployeeAllowance" ADD CONSTRAINT "CentralEmployeeAllowance_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "CentralEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CentralEmployeeVariablePay" ADD CONSTRAINT "CentralEmployeeVariablePay_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "CentralEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CentralEmployeeVisaImmigration" ADD CONSTRAINT "CentralEmployeeVisaImmigration_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "CentralEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CentralEmployeePreviousPassport" ADD CONSTRAINT "CentralEmployeePreviousPassport_visaImmigrationId_fkey" FOREIGN KEY ("visaImmigrationId") REFERENCES "CentralEmployeeVisaImmigration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CentralEmployeePreviousResidenceVisa" ADD CONSTRAINT "CentralEmployeePreviousResidenceVisa_visaImmigrationId_fkey" FOREIGN KEY ("visaImmigrationId") REFERENCES "CentralEmployeeVisaImmigration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CentralEmployeeEmergencyContact" ADD CONSTRAINT "CentralEmployeeEmergencyContact_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "CentralEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CentralEmployeeLanguageSkill" ADD CONSTRAINT "CentralEmployeeLanguageSkill_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "CentralEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CentralEmployeeComputerSkill" ADD CONSTRAINT "CentralEmployeeComputerSkill_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "CentralEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CentralEmployeePreviousEmployment" ADD CONSTRAINT "CentralEmployeePreviousEmployment_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "CentralEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CentralEmployeeEducation" ADD CONSTRAINT "CentralEmployeeEducation_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "CentralEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CentralEmployeePersonalReference" ADD CONSTRAINT "CentralEmployeePersonalReference_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "CentralEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CentralEmployeeDocument" ADD CONSTRAINT "CentralEmployeeDocument_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "CentralEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

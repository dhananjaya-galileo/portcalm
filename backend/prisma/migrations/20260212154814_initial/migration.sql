-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE', 'OTHER');

-- CreateEnum
CREATE TYPE "MaritalStatus" AS ENUM ('SINGLE', 'MARRIED', 'DIVORCED');

-- CreateEnum
CREATE TYPE "Religion" AS ENUM ('BUDDHISM', 'HINDUISM', 'ISLAM', 'CHRISTIANITY', 'OTHER');

-- CreateEnum
CREATE TYPE "EmploymentType" AS ENUM ('PERMANENT', 'CONTRACT', 'TEMPORARY', 'INTERN');

-- CreateEnum
CREATE TYPE "ResidencyType" AS ENUM ('LOCAL', 'EXPAT');

-- CreateEnum
CREATE TYPE "ProficiencyLevel" AS ENUM ('EXCELLENT', 'GOOD', 'FAIR', 'POOR', 'NONE');

-- CreateEnum
CREATE TYPE "SkillLevel" AS ENUM ('VERY_GOOD', 'GOOD', 'FAIR');

-- CreateEnum
CREATE TYPE "LandingEndorsementType" AS ENUM ('FIRST_ISSUANCE', 'REAPPLY');

-- CreateEnum
CREATE TYPE "HealthCheckStatus" AS ENUM ('PENDING', 'COMPLETED', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ResidenceVisaApplicationType" AS ENUM ('FIRST_ISSUANCE', 'EXTENSION');

-- CreateEnum
CREATE TYPE "EducationLevel" AS ENUM ('PRIMARY', 'SECONDARY', 'ADVANCED_LEVEL', 'ADVANCE_LEVEL', 'HIGHER_EDUCATION', 'HIGHER', 'PROFESSIONAL');

-- CreateEnum
CREATE TYPE "EntryType" AS ENUM ('LE', 'ENTRY_VISA', 'POEA');

-- CreateEnum
CREATE TYPE "RelationWithCandidate" AS ENUM ('SELF', 'SPOUSE', 'CHILDREN', 'DEPENDENT');

-- CreateEnum
CREATE TYPE "VariablePayType" AS ENUM ('INCENTIVE', 'ATTENDANCE', 'CS_BONUS', 'POSITION_BONUS');

-- CreateEnum
CREATE TYPE "Level" AS ENUM ('JUNIOR', 'ENTRY_MID', 'SENIOR');

-- CreateEnum
CREATE TYPE "CandidateType" AS ENUM ('LOCAL', 'EXPAT');

-- CreateEnum
CREATE TYPE "OnboardingStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ApprovalAction" AS ENUM ('APPROVED', 'REJECTED', 'RETURNED', 'CANCELLED', 'PENDING');

-- CreateEnum
CREATE TYPE "WorkOrderStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "WorkOrderType" AS ENUM ('LE', 'HCU', 'RV', 'BRV', 'ADHOC');

-- CreateEnum
CREATE TYPE "PettyCashStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'SETTLED');

-- CreateEnum
CREATE TYPE "LEWorkOrderStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "BatchStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "PcecType" AS ENUM ('LE', 'LE_DEPENDANT', 'ENTRY_VISA');

-- CreateTable
CREATE TABLE "Bank" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Bank_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BankBranch" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "swiftCode" TEXT NOT NULL,
    "bankId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BankBranch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Divisions" (
    "id" UUID NOT NULL,
    "companyName" VARCHAR(255) NOT NULL,
    "productCode" VARCHAR(50) NOT NULL,
    "subDivisionId" UUID,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "phone" VARCHAR(20) NOT NULL,
    "email" TEXT NOT NULL,
    "ownerName" VARCHAR(255) NOT NULL,
    "registrationNumber" VARCHAR(100) NOT NULL,
    "address" TEXT,
    "countryName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Divisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DivisionsFeeStructure" (
    "id" TEXT NOT NULL,
    "divisionId" UUID NOT NULL,
    "fixedFees" JSONB NOT NULL,
    "localEmployeeFees" JSONB NOT NULL,
    "expatEmployeeFees" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DivisionsFeeStructure_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubDivisions" (
    "id" UUID NOT NULL,
    "divisionId" UUID NOT NULL,
    "lobCode" VARCHAR(50) NOT NULL,
    "lobName" VARCHAR(50) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "location" TEXT NOT NULL,
    "shiftTime" TEXT[],
    "hrbpId" UUID,
    "hrbpHeadId" UUID,
    "divisionHeadId" UUID,
    "divisionErId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SubDivisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserDivisionScope" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "divisionId" UUID NOT NULL,
    "scopeLevel" VARCHAR(50) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "UserDivisionScope_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PasswordResetToken" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" VARCHAR(255) NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "used" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordResetToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RefreshToken" (
    "id" UUID NOT NULL,
    "token" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMPTZ(6),

    CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ModuleRegistry" (
    "id" UUID NOT NULL,
    "code" VARCHAR(100) NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "description" TEXT,
    "canRead" BOOLEAN NOT NULL DEFAULT false,
    "canWrite" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ModuleRegistry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Candidate" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT,
    "employeeNo" TEXT,
    "hrNo" TEXT,
    "positionAppliedFor" TEXT NOT NULL,
    "howDidYouHear" TEXT,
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
    "leOrEntryVisaIssued" BOOLEAN DEFAULT false,
    "pcecReferenceNumber" TEXT,
    "isPcecCleared" BOOLEAN DEFAULT false,
    "isPassportHandOvered" BOOLEAN DEFAULT false,
    "isPassportCollected" BOOLEAN DEFAULT false,
    "isHcuCleared" BOOLEAN DEFAULT false,
    "flightNumber" TEXT,
    "departureDateTime" TIMESTAMP(3),
    "arrivalDateTime" TIMESTAMP(3),
    "departureLocation" TEXT,
    "arrivalLocation" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Candidate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CandidateAllowance" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "allowanceType" TEXT NOT NULL,
    "amount" TEXT NOT NULL,
    "currencyType" TEXT NOT NULL DEFAULT 'USD',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CandidateAllowance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CandidateVisaImmigration" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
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

    CONSTRAINT "CandidateVisaImmigration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CandidatePreviousPassport" (
    "id" TEXT NOT NULL,
    "visaImmigrationId" TEXT NOT NULL,
    "passportNumber" TEXT NOT NULL,
    "dateIssued" TIMESTAMP(3) NOT NULL,
    "dateExpiry" TIMESTAMP(3) NOT NULL,
    "placeIssued" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CandidatePreviousPassport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CandidatePreviousResidenceVisa" (
    "id" TEXT NOT NULL,
    "visaImmigrationId" TEXT NOT NULL,
    "visaNumber" TEXT NOT NULL,
    "issuedDate" TIMESTAMP(3) NOT NULL,
    "expiryDate" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CandidatePreviousResidenceVisa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CandidateEmergencyContact" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "emergencyContactName" TEXT,
    "emergencyRelationship" TEXT,
    "emergencyAddress" TEXT,
    "emergencyEmail" TEXT,
    "emergencyOfficeNo" TEXT,
    "emergencyMobileNo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CandidateEmergencyContact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CandidateLanguageSkill" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "speak" "SkillLevel",
    "speakLevel" "ProficiencyLevel",
    "read" "SkillLevel",
    "readLevel" "ProficiencyLevel",
    "write" "SkillLevel",
    "writeLevel" "ProficiencyLevel",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CandidateLanguageSkill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CandidateComputerSkill" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "skillName" TEXT NOT NULL,
    "proficiency" "SkillLevel" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CandidateComputerSkill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CandidatePreviousEmployment" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "employmentPeriod" TEXT NOT NULL,
    "reasonOfLeaving" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CandidatePreviousEmployment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CandidateEducation" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "educationType" "EducationLevel" NOT NULL,
    "institution" TEXT NOT NULL,
    "yearFrom" TIMESTAMP(3) NOT NULL,
    "yearTo" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CandidateEducation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CandidatePersonalReference" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "designation" TEXT NOT NULL,
    "contactNo" TEXT NOT NULL,
    "emailAddress" TEXT,
    "isFormerEmployer" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CandidatePersonalReference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CandidateDocument" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "documentType" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileKey" TEXT NOT NULL,
    "fileSize" INTEGER,
    "mimeType" TEXT,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,

    CONSTRAINT "CandidateDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CandidateVariablePay" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "variableType" "VariablePayType" NOT NULL,
    "amount" TEXT NOT NULL,
    "currencyType" TEXT NOT NULL DEFAULT 'USD',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CandidateVariablePay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Department" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Department_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Designation" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "level" "Level" NOT NULL,
    "departmentId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Designation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Workflow" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Workflow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkflowStep" (
    "id" TEXT NOT NULL,
    "workflowId" TEXT NOT NULL,
    "stepOrder" INTEGER NOT NULL,
    "role" TEXT NOT NULL,
    "conditionField" TEXT,
    "conditionValue" TEXT,

    CONSTRAINT "WorkflowStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OnboardingForm" (
    "id" TEXT NOT NULL,
    "candidateName" TEXT NOT NULL,
    "candidateType" "CandidateType" NOT NULL,
    "workflowId" TEXT NOT NULL,
    "currentStepOrder" INTEGER NOT NULL,
    "createdBy" UUID NOT NULL,
    "status" "OnboardingStatus" NOT NULL DEFAULT 'PENDING',

    CONSTRAINT "OnboardingForm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApprovalTransaction" (
    "id" TEXT NOT NULL,
    "formId" TEXT NOT NULL,
    "stepOrder" INTEGER NOT NULL,
    "role" TEXT NOT NULL,
    "action" "ApprovalAction" NOT NULL,
    "actedBy" UUID NOT NULL,
    "comment" TEXT,
    "actedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApprovalTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FxRate" (
    "id" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "fromCurrency" TEXT NOT NULL DEFAULT 'USD',
    "toCurrency" TEXT NOT NULL DEFAULT 'LKR',
    "rate" DECIMAL(65,30) NOT NULL,
    "uploadedBy" TEXT NOT NULL,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locked" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "FxRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkOrder" (
    "id" TEXT NOT NULL,
    "workOrderNo" TEXT NOT NULL,
    "createdBy" TEXT NOT NULL,
    "status" "WorkOrderStatus" NOT NULL DEFAULT 'DRAFT',
    "fxRateId" TEXT NOT NULL,
    "totalUsd" DECIMAL(65,30) NOT NULL,
    "totalLkr" DECIMAL(65,30) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkOrderItem" (
    "id" TEXT NOT NULL,
    "workOrderId" TEXT NOT NULL,
    "type" "WorkOrderType" NOT NULL,
    "amountUsd" DECIMAL(65,30) NOT NULL,
    "amountLkr" DECIMAL(65,30) NOT NULL,

    CONSTRAINT "WorkOrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PettyCash" (
    "id" TEXT NOT NULL,
    "workOrderId" TEXT NOT NULL,
    "amountLkr" DECIMAL(65,30) NOT NULL,
    "status" "PettyCashStatus" NOT NULL DEFAULT 'PENDING',
    "approvedBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PettyCash_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Ledger" (
    "id" TEXT NOT NULL,
    "refType" TEXT NOT NULL,
    "refId" TEXT NOT NULL,
    "debit" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "credit" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Ledger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Permission" (
    "id" UUID NOT NULL,
    "moduleCode" VARCHAR(100) NOT NULL,
    "action" VARCHAR(50) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "canRead" BOOLEAN NOT NULL DEFAULT false,
    "canWrite" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Permission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RolePermission" (
    "id" UUID NOT NULL,
    "roleId" UUID NOT NULL,
    "permissionId" UUID NOT NULL,

    CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Roles" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "displayName" TEXT,
    "description" TEXT,
    "isSystemRole" BOOLEAN DEFAULT false,
    "createdAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3),

    CONSTRAINT "Roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "publicId" UUID NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "phone" VARCHAR(20),
    "passwordHash" TEXT NOT NULL,
    "lastLoginAt" TIMESTAMPTZ(6),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" UUID,
    "updatedAt" TIMESTAMPTZ(6),
    "updatedBy" UUID,
    "role" TEXT NOT NULL,
    "deletedAt" TIMESTAMPTZ(6),
    "deletedBy" UUID,
    "name" VARCHAR(255),
    "team" TEXT,
    "isInvited" BOOLEAN NOT NULL DEFAULT true,
    "isAccepted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserRoles" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "roleId" UUID NOT NULL,

    CONSTRAINT "UserRoles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UsersManagementDb" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "phone" VARCHAR(20),
    "team" VARCHAR(100),
    "role" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "UsersManagementDb_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DieRequestBatch" (
    "id" UUID NOT NULL,
    "pcecRefNo" TEXT NOT NULL,
    "coverLetterIssueDate" TIMESTAMP(3),
    "coverLetterKey" TEXT,
    "requestLetterKey" TEXT,
    "issueDate" TIMESTAMP(3),
    "status" "BatchStatus" NOT NULL DEFAULT 'OPEN',
    "isApproved" BOOLEAN NOT NULL DEFAULT false,
    "approvedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DieRequestBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DieRequestCandidate" (
    "id" UUID NOT NULL,
    "dieRequestBatchId" UUID NOT NULL,
    "candidateId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DieRequestCandidate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HcuWorkOrder" (
    "id" UUID NOT NULL,
    "divisionId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "currencyCode" VARCHAR(10) NOT NULL DEFAULT 'USD',
    "description" TEXT,
    "status" "LEWorkOrderStatus" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HcuWorkOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HcuWorkOrderCandidate" (
    "id" UUID NOT NULL,
    "hcuWorkOrderId" UUID NOT NULL,
    "candidateId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL DEFAULT 75,
    "glCode" TEXT NOT NULL DEFAULT '5250610027044',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HcuWorkOrderCandidate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HcuBatch" (
    "id" UUID NOT NULL,
    "batchNo" TEXT NOT NULL,
    "batchDate" TIMESTAMP(3) NOT NULL,
    "totalAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "status" "BatchStatus" NOT NULL DEFAULT 'OPEN',
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HcuBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HcuBatchItem" (
    "id" UUID NOT NULL,
    "batchId" UUID NOT NULL,
    "hcuWorkOrderCandidateId" UUID NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "glCode" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HcuBatchItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeWorkOrder" (
    "id" UUID NOT NULL,
    "divisionId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "currencyCode" VARCHAR(10) NOT NULL DEFAULT 'USD',
    "description" TEXT,
    "status" "LEWorkOrderStatus" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeWorkOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeWorkOrderCandidate" (
    "id" UUID NOT NULL,
    "leWorkOrderId" UUID NOT NULL,
    "candidateId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL DEFAULT 56,
    "glCode" TEXT NOT NULL DEFAULT '5250610027044',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeWorkOrderCandidate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeBatch" (
    "id" UUID NOT NULL,
    "batchNo" TEXT NOT NULL,
    "batchDate" TIMESTAMP(3) NOT NULL,
    "totalAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "status" "BatchStatus" NOT NULL DEFAULT 'OPEN',
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeBatchItem" (
    "id" UUID NOT NULL,
    "batchId" UUID NOT NULL,
    "leWorkOrderCandidateId" UUID NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "glCode" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeBatchItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PcecRequestBatch" (
    "id" UUID NOT NULL,
    "leBatchId" UUID NOT NULL,
    "type" "PcecType" NOT NULL,
    "requestNo" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "isApproved" BOOLEAN NOT NULL DEFAULT false,
    "documentKeys" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PcecRequestBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PcecRequestItem" (
    "id" UUID NOT NULL,
    "pcecBatchId" UUID NOT NULL,
    "leBatchItemId" UUID NOT NULL,
    "candidateId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PcecRequestItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Bank_code_key" ON "Bank"("code");

-- CreateIndex
CREATE UNIQUE INDEX "BankBranch_bankId_code_key" ON "BankBranch"("bankId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "Divisions_productCode_key" ON "Divisions"("productCode");

-- CreateIndex
CREATE UNIQUE INDEX "Divisions_phone_key" ON "Divisions"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "Divisions_email_key" ON "Divisions"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Divisions_registrationNumber_key" ON "Divisions"("registrationNumber");

-- CreateIndex
CREATE INDEX "Divisions_productCode_idx" ON "Divisions"("productCode");

-- CreateIndex
CREATE UNIQUE INDEX "SubDivisions_lobCode_key" ON "SubDivisions"("lobCode");

-- CreateIndex
CREATE UNIQUE INDEX "SubDivisions_divisionHeadId_key" ON "SubDivisions"("divisionHeadId");

-- CreateIndex
CREATE UNIQUE INDEX "SubDivisions_divisionErId_key" ON "SubDivisions"("divisionErId");

-- CreateIndex
CREATE INDEX "SubDivisions_divisionId_idx" ON "SubDivisions"("divisionId");

-- CreateIndex
CREATE UNIQUE INDEX "UserDivisionScope_userId_key" ON "UserDivisionScope"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "UserDivisionScope_divisionId_key" ON "UserDivisionScope"("divisionId");

-- CreateIndex
CREATE UNIQUE INDEX "UserDivisionScope_userId_divisionId_scopeLevel_key" ON "UserDivisionScope"("userId", "divisionId", "scopeLevel");

-- CreateIndex
CREATE UNIQUE INDEX "RefreshToken_token_key" ON "RefreshToken"("token");

-- CreateIndex
CREATE INDEX "RefreshToken_userId_idx" ON "RefreshToken"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ModuleRegistry_code_key" ON "ModuleRegistry"("code");

-- CreateIndex
CREATE UNIQUE INDEX "ModuleRegistry_name_key" ON "ModuleRegistry"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Candidate_employeeId_key" ON "Candidate"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "Candidate_employeeNo_key" ON "Candidate"("employeeNo");

-- CreateIndex
CREATE UNIQUE INDEX "Candidate_nicOrPassport_key" ON "Candidate"("nicOrPassport");

-- CreateIndex
CREATE UNIQUE INDEX "Candidate_tinNumber_key" ON "Candidate"("tinNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Candidate_contactNumber_key" ON "Candidate"("contactNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Candidate_email_key" ON "Candidate"("email");

-- CreateIndex
CREATE INDEX "Candidate_employeeId_idx" ON "Candidate"("employeeId");

-- CreateIndex
CREATE INDEX "Candidate_email_idx" ON "Candidate"("email");

-- CreateIndex
CREATE INDEX "Candidate_nicOrPassport_idx" ON "Candidate"("nicOrPassport");

-- CreateIndex
CREATE INDEX "Candidate_divisionCode_subdivisionCode_idx" ON "Candidate"("divisionCode", "subdivisionCode");

-- CreateIndex
CREATE INDEX "Candidate_divisionCode_idx" ON "Candidate"("divisionCode");

-- CreateIndex
CREATE INDEX "Candidate_subdivisionCode_idx" ON "Candidate"("subdivisionCode");

-- CreateIndex
CREATE INDEX "CandidateAllowance_candidateId_idx" ON "CandidateAllowance"("candidateId");

-- CreateIndex
CREATE UNIQUE INDEX "CandidateVisaImmigration_passportNumber_key" ON "CandidateVisaImmigration"("passportNumber");

-- CreateIndex
CREATE UNIQUE INDEX "CandidateVisaImmigration_residenceVisaNumber_key" ON "CandidateVisaImmigration"("residenceVisaNumber");

-- CreateIndex
CREATE INDEX "CandidatePreviousPassport_visaImmigrationId_idx" ON "CandidatePreviousPassport"("visaImmigrationId");

-- CreateIndex
CREATE INDEX "CandidatePreviousResidenceVisa_visaImmigrationId_idx" ON "CandidatePreviousResidenceVisa"("visaImmigrationId");

-- CreateIndex
CREATE INDEX "CandidateEmergencyContact_candidateId_idx" ON "CandidateEmergencyContact"("candidateId");

-- CreateIndex
CREATE INDEX "CandidateLanguageSkill_candidateId_idx" ON "CandidateLanguageSkill"("candidateId");

-- CreateIndex
CREATE UNIQUE INDEX "CandidateLanguageSkill_candidateId_language_key" ON "CandidateLanguageSkill"("candidateId", "language");

-- CreateIndex
CREATE INDEX "CandidateComputerSkill_candidateId_idx" ON "CandidateComputerSkill"("candidateId");

-- CreateIndex
CREATE INDEX "CandidatePreviousEmployment_candidateId_idx" ON "CandidatePreviousEmployment"("candidateId");

-- CreateIndex
CREATE INDEX "CandidateEducation_candidateId_idx" ON "CandidateEducation"("candidateId");

-- CreateIndex
CREATE INDEX "CandidatePersonalReference_candidateId_idx" ON "CandidatePersonalReference"("candidateId");

-- CreateIndex
CREATE UNIQUE INDEX "CandidateDocument_fileKey_key" ON "CandidateDocument"("fileKey");

-- CreateIndex
CREATE INDEX "CandidateDocument_candidateId_idx" ON "CandidateDocument"("candidateId");

-- CreateIndex
CREATE INDEX "CandidateDocument_documentType_idx" ON "CandidateDocument"("documentType");

-- CreateIndex
CREATE INDEX "CandidateDocument_candidateId_documentType_idx" ON "CandidateDocument"("candidateId", "documentType");

-- CreateIndex
CREATE INDEX "CandidateVariablePay_candidateId_idx" ON "CandidateVariablePay"("candidateId");

-- CreateIndex
CREATE UNIQUE INDEX "Department_name_key" ON "Department"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Workflow_code_key" ON "Workflow"("code");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowStep_workflowId_stepOrder_key" ON "WorkflowStep"("workflowId", "stepOrder");

-- CreateIndex
CREATE UNIQUE INDEX "OnboardingForm_id_key" ON "OnboardingForm"("id");

-- CreateIndex
CREATE INDEX "OnboardingForm_createdBy_id_idx" ON "OnboardingForm"("createdBy", "id");

-- CreateIndex
CREATE UNIQUE INDEX "FxRate_date_key" ON "FxRate"("date");

-- CreateIndex
CREATE UNIQUE INDEX "WorkOrder_workOrderNo_key" ON "WorkOrder"("workOrderNo");

-- CreateIndex
CREATE UNIQUE INDEX "PettyCash_workOrderId_key" ON "PettyCash"("workOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "Permission_id_key" ON "Permission"("id");

-- CreateIndex
CREATE UNIQUE INDEX "Permission_moduleCode_id_key" ON "Permission"("moduleCode", "id");

-- CreateIndex
CREATE UNIQUE INDEX "RolePermission_roleId_permissionId_key" ON "RolePermission"("roleId", "permissionId");

-- CreateIndex
CREATE UNIQUE INDEX "Roles_name_key" ON "Roles"("name");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_email_idx" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_phone_idx" ON "User"("phone");

-- CreateIndex
CREATE INDEX "User_createdAt_idx" ON "User"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "UserRoles_userId_key" ON "UserRoles"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "UserRoles_userId_roleId_key" ON "UserRoles"("userId", "roleId");

-- CreateIndex
CREATE UNIQUE INDEX "UsersManagementDb_email_key" ON "UsersManagementDb"("email");

-- CreateIndex
CREATE UNIQUE INDEX "DieRequestCandidate_candidateId_key" ON "DieRequestCandidate"("candidateId");

-- CreateIndex
CREATE INDEX "DieRequestCandidate_dieRequestBatchId_idx" ON "DieRequestCandidate"("dieRequestBatchId");

-- CreateIndex
CREATE INDEX "DieRequestCandidate_candidateId_idx" ON "DieRequestCandidate"("candidateId");

-- CreateIndex
CREATE UNIQUE INDEX "HcuWorkOrder_divisionId_date_key" ON "HcuWorkOrder"("divisionId", "date");

-- CreateIndex
CREATE INDEX "HcuWorkOrderCandidate_hcuWorkOrderId_idx" ON "HcuWorkOrderCandidate"("hcuWorkOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "HcuBatch_batchNo_key" ON "HcuBatch"("batchNo");

-- CreateIndex
CREATE INDEX "HcuBatchItem_batchId_idx" ON "HcuBatchItem"("batchId");

-- CreateIndex
CREATE UNIQUE INDEX "HcuBatchItem_hcuWorkOrderCandidateId_key" ON "HcuBatchItem"("hcuWorkOrderCandidateId");

-- CreateIndex
CREATE UNIQUE INDEX "LeWorkOrder_divisionId_date_key" ON "LeWorkOrder"("divisionId", "date");

-- CreateIndex
CREATE INDEX "LeWorkOrderCandidate_leWorkOrderId_idx" ON "LeWorkOrderCandidate"("leWorkOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "LeBatch_batchNo_key" ON "LeBatch"("batchNo");

-- CreateIndex
CREATE INDEX "LeBatchItem_batchId_idx" ON "LeBatchItem"("batchId");

-- CreateIndex
CREATE UNIQUE INDEX "LeBatchItem_leWorkOrderCandidateId_key" ON "LeBatchItem"("leWorkOrderCandidateId");

-- CreateIndex
CREATE UNIQUE INDEX "PcecRequestBatch_requestNo_key" ON "PcecRequestBatch"("requestNo");

-- CreateIndex
CREATE UNIQUE INDEX "PcecRequestItem_leBatchItemId_key" ON "PcecRequestItem"("leBatchItemId");

-- AddForeignKey
ALTER TABLE "BankBranch" ADD CONSTRAINT "BankBranch_bankId_fkey" FOREIGN KEY ("bankId") REFERENCES "Bank"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Divisions" ADD CONSTRAINT "Divisions_email_fkey" FOREIGN KEY ("email") REFERENCES "User"("email") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DivisionsFeeStructure" ADD CONSTRAINT "DivisionsFeeStructure_divisionId_fkey" FOREIGN KEY ("divisionId") REFERENCES "Divisions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubDivisions" ADD CONSTRAINT "SubDivisions_hrbpId_fkey" FOREIGN KEY ("hrbpId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubDivisions" ADD CONSTRAINT "SubDivisions_hrbpHeadId_fkey" FOREIGN KEY ("hrbpHeadId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubDivisions" ADD CONSTRAINT "SubDivisions_divisionErId_fkey" FOREIGN KEY ("divisionErId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubDivisions" ADD CONSTRAINT "SubDivisions_divisionHeadId_fkey" FOREIGN KEY ("divisionHeadId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubDivisions" ADD CONSTRAINT "SubDivisions_divisionId_fkey" FOREIGN KEY ("divisionId") REFERENCES "Divisions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserDivisionScope" ADD CONSTRAINT "UserDivisionScope_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserDivisionScope" ADD CONSTRAINT "UserDivisionScope_divisionId_fkey" FOREIGN KEY ("divisionId") REFERENCES "Divisions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PasswordResetToken" ADD CONSTRAINT "PasswordResetToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Candidate" ADD CONSTRAINT "Candidate_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Candidate" ADD CONSTRAINT "Candidate_designationId_fkey" FOREIGN KEY ("designationId") REFERENCES "Designation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateAllowance" ADD CONSTRAINT "CandidateAllowance_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateVisaImmigration" ADD CONSTRAINT "CandidateVisaImmigration_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidatePreviousPassport" ADD CONSTRAINT "CandidatePreviousPassport_visaImmigrationId_fkey" FOREIGN KEY ("visaImmigrationId") REFERENCES "CandidateVisaImmigration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidatePreviousResidenceVisa" ADD CONSTRAINT "CandidatePreviousResidenceVisa_visaImmigrationId_fkey" FOREIGN KEY ("visaImmigrationId") REFERENCES "CandidateVisaImmigration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateEmergencyContact" ADD CONSTRAINT "CandidateEmergencyContact_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateLanguageSkill" ADD CONSTRAINT "CandidateLanguageSkill_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateComputerSkill" ADD CONSTRAINT "CandidateComputerSkill_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidatePreviousEmployment" ADD CONSTRAINT "CandidatePreviousEmployment_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateEducation" ADD CONSTRAINT "CandidateEducation_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidatePersonalReference" ADD CONSTRAINT "CandidatePersonalReference_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateDocument" ADD CONSTRAINT "CandidateDocument_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateVariablePay" ADD CONSTRAINT "CandidateVariablePay_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Designation" ADD CONSTRAINT "Designation_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowStep" ADD CONSTRAINT "WorkflowStep_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "Workflow"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OnboardingForm" ADD CONSTRAINT "OnboardingForm_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OnboardingForm" ADD CONSTRAINT "OnboardingForm_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "Workflow"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalTransaction" ADD CONSTRAINT "ApprovalTransaction_actedBy_fkey" FOREIGN KEY ("actedBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalTransaction" ADD CONSTRAINT "ApprovalTransaction_formId_fkey" FOREIGN KEY ("formId") REFERENCES "OnboardingForm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_fxRateId_fkey" FOREIGN KEY ("fxRateId") REFERENCES "FxRate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrderItem" ADD CONSTRAINT "WorkOrderItem_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PettyCash" ADD CONSTRAINT "PettyCash_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "Permission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserRoles" ADD CONSTRAINT "UserRoles_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserRoles" ADD CONSTRAINT "UserRoles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DieRequestCandidate" ADD CONSTRAINT "DieRequestCandidate_dieRequestBatchId_fkey" FOREIGN KEY ("dieRequestBatchId") REFERENCES "DieRequestBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DieRequestCandidate" ADD CONSTRAINT "DieRequestCandidate_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HcuWorkOrderCandidate" ADD CONSTRAINT "HcuWorkOrderCandidate_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HcuWorkOrderCandidate" ADD CONSTRAINT "HcuWorkOrderCandidate_hcuWorkOrderId_fkey" FOREIGN KEY ("hcuWorkOrderId") REFERENCES "HcuWorkOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HcuBatchItem" ADD CONSTRAINT "HcuBatchItem_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "HcuBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HcuBatchItem" ADD CONSTRAINT "HcuBatchItem_hcuWorkOrderCandidateId_fkey" FOREIGN KEY ("hcuWorkOrderCandidateId") REFERENCES "HcuWorkOrderCandidate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeWorkOrderCandidate" ADD CONSTRAINT "LeWorkOrderCandidate_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeWorkOrderCandidate" ADD CONSTRAINT "LeWorkOrderCandidate_leWorkOrderId_fkey" FOREIGN KEY ("leWorkOrderId") REFERENCES "LeWorkOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeBatchItem" ADD CONSTRAINT "LeBatchItem_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "LeBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeBatchItem" ADD CONSTRAINT "LeBatchItem_leWorkOrderCandidateId_fkey" FOREIGN KEY ("leWorkOrderCandidateId") REFERENCES "LeWorkOrderCandidate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PcecRequestBatch" ADD CONSTRAINT "PcecRequestBatch_leBatchId_fkey" FOREIGN KEY ("leBatchId") REFERENCES "LeBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PcecRequestItem" ADD CONSTRAINT "PcecRequestItem_pcecBatchId_fkey" FOREIGN KEY ("pcecBatchId") REFERENCES "PcecRequestBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PcecRequestItem" ADD CONSTRAINT "PcecRequestItem_leBatchItemId_fkey" FOREIGN KEY ("leBatchItemId") REFERENCES "LeBatchItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PcecRequestItem" ADD CONSTRAINT "PcecRequestItem_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

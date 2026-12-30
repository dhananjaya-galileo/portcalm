-- AlterTable
ALTER TABLE "Candidate" ADD COLUMN IF NOT EXISTS "flightApprovalStatus" TEXT DEFAULT 'APPROVED',
ADD COLUMN IF NOT EXISTS "flightRejectionReason" TEXT,
ADD COLUMN IF NOT EXISTS "hrbpConfirmed" BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS "hrbpRejectionReason" TEXT;

-- AlterTable
ALTER TABLE "CandidateVisaImmigration" ADD COLUMN IF NOT EXISTS "flightApprovalStatus" TEXT DEFAULT 'APPROVED',
ADD COLUMN IF NOT EXISTS "flightRejectionReason" TEXT,
ADD COLUMN IF NOT EXISTS "hrbpConfirmed" BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS "hrbpRejectionReason" TEXT;

-- AlterTable
ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "flightApprovalStatus" TEXT DEFAULT 'APPROVED',
ADD COLUMN IF NOT EXISTS "flightRejectionReason" TEXT,
ADD COLUMN IF NOT EXISTS "hrbpConfirmed" BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS "hrbpRejectionReason" TEXT;

-- AlterTable
ALTER TABLE "EmployeeVisaImmigration" ADD COLUMN IF NOT EXISTS "flightApprovalStatus" TEXT DEFAULT 'APPROVED',
ADD COLUMN IF NOT EXISTS "flightRejectionReason" TEXT,
ADD COLUMN IF NOT EXISTS "hrbpConfirmed" BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS "hrbpRejectionReason" TEXT;


-- AlterTable: Employee induction fields
ALTER TABLE "Employee"
ADD COLUMN IF NOT EXISTS "inductionCompleted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "inductionDate" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "inductionBooked" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "inductionBookedDate" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "inductionBookingNotes" TEXT;

-- AlterTable: Candidate induction booking fields
ALTER TABLE "Candidate"
ADD COLUMN IF NOT EXISTS "inductionBooked" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "inductionBookedDate" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "inductionBookingNotes" TEXT;

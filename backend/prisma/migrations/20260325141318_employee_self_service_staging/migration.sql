-- DropIndex
DROP INDEX IF EXISTS "PerformanceReview_employeeId_reviewPeriod_key";

-- CreateTable
CREATE TABLE "EmployeeProfileUpdateRequest" (
    "id" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeProfileUpdateRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeDocumentUploadRequest" (
    "id" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "documents" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeDocumentUploadRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeProfileUpdateRequest_eventId_key" ON "EmployeeProfileUpdateRequest"("eventId");

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeDocumentUploadRequest_eventId_key" ON "EmployeeDocumentUploadRequest"("eventId");

-- AddForeignKey
ALTER TABLE "EmployeeProfileUpdateRequest" ADD CONSTRAINT "EmployeeProfileUpdateRequest_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "EmployeeEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeDocumentUploadRequest" ADD CONSTRAINT "EmployeeDocumentUploadRequest_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "EmployeeEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

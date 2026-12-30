-- CreateIndex
CREATE INDEX "EmployeeConfirmation_employeeId_idx" ON "EmployeeConfirmation"("employeeId");

-- CreateIndex
CREATE INDEX "EmployeeConfirmation_supervisorId_idx" ON "EmployeeConfirmation"("supervisorId");

-- CreateIndex
CREATE INDEX "EmployeeConfirmation_recommendedStatus_idx" ON "EmployeeConfirmation"("recommendedStatus");

-- CreateIndex
CREATE INDEX "EmployeeConfirmation_isDivisionApproved_idx" ON "EmployeeConfirmation"("isDivisionApproved");

-- CreateIndex
CREATE INDEX "EmployeePIP_employeeId_idx" ON "EmployeePIP"("employeeId");

-- CreateIndex
CREATE INDEX "EmployeePIP_supervisorId_idx" ON "EmployeePIP"("supervisorId");

-- CreateIndex
CREATE INDEX "EmployeePIP_status_idx" ON "EmployeePIP"("status");

-- CreateIndex
CREATE INDEX "EmployeePIP_isDivisionApproved_idx" ON "EmployeePIP"("isDivisionApproved");

-- CreateIndex
CREATE INDEX "EmployeePIP_endDate_idx" ON "EmployeePIP"("endDate");

-- CreateIndex
CREATE INDEX "PerformanceReview_employeeId_idx" ON "PerformanceReview"("employeeId");

-- CreateIndex
CREATE INDEX "PerformanceReview_supervisorId_idx" ON "PerformanceReview"("supervisorId");

-- CreateIndex
CREATE INDEX "PerformanceReview_status_idx" ON "PerformanceReview"("status");

-- CreateIndex
CREATE INDEX "PerformanceReview_reviewPeriod_idx" ON "PerformanceReview"("reviewPeriod");

-- CreateIndex
CREATE INDEX "PerformanceReview_isDivisionApproved_idx" ON "PerformanceReview"("isDivisionApproved");

-- CreateIndex
CREATE INDEX "SupervisorMapping_supervisorId_idx" ON "SupervisorMapping"("supervisorId");

-- CreateIndex
CREATE INDEX "SupervisorMapping_subordinateId_idx" ON "SupervisorMapping"("subordinateId");

-- CreateIndex
CREATE INDEX "SupervisorMapping_departmentId_idx" ON "SupervisorMapping"("departmentId");

-- CreateIndex
CREATE INDEX "notification_audits_notificationId_idx" ON "notification_audits"("notificationId");

-- CreateIndex
CREATE INDEX "notifications_isActionRequired_idx" ON "notifications"("isActionRequired");

-- CreateIndex
CREATE INDEX "notifications_deadline_idx" ON "notifications"("deadline");

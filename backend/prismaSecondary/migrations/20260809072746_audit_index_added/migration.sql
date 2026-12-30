-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_entity_idx" ON "AuditLog"("entity");

-- CreateIndex
CREATE INDEX "AuditLog_action_idx" ON "AuditLog"("action");

-- CreateIndex
CREATE INDEX "AuditLog_userEmail_idx" ON "AuditLog"("userEmail");

-- CreateIndex
CREATE INDEX "AuditLog_userId_idx" ON "AuditLog"("userId");

-- CreateIndex
CREATE INDEX "AuditLog_entityId_idx" ON "AuditLog"("entityId");

-- CreateIndex
CREATE INDEX "BillingAuditLog_divisionCode_idx" ON "BillingAuditLog"("divisionCode");

-- CreateIndex
CREATE INDEX "BillingAuditLog_subdivisionCode_idx" ON "BillingAuditLog"("subdivisionCode");

-- CreateIndex
CREATE INDEX "BillingAuditLog_billingCategory_idx" ON "BillingAuditLog"("billingCategory");

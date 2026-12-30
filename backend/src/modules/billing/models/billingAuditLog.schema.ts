import mongoose from "mongoose";

const BillingAuditLogSchema = new mongoose.Schema({
  userId: String,
  userEmail: String,
  role: String,

  action: String,      // ENGINE_RUN | ENGINE_GENERATE_BY_DATE | ENGINE_ENTITY_BILLED | TRANSACTION_CREATED | TRANSACTION_UPDATED | TRANSACTION_DELETED | GENERATE_REPORTS | BULK_CREATE
  entity: String,      // BillingPeriod | BillingTransaction | BillingReport
  entityId: String,

  billingPeriodId: String,
  divisionCode: String,
  subdivisionCode: String,
  billingCategory: String, // LEP | RVP | ONB | HRM

  entityEmail: String,   // candidate/employee email for entity-level events
  candidateId: String,
  employeeId: String,

  amount: Number,

  before: Object,
  after: Object,

  ipAddress: String,
  requestPath: String,
  method: String,

  createdAt: { type: Date, default: Date.now },
});

BillingAuditLogSchema.index({ entity: 1, entityId: 1 });
BillingAuditLogSchema.index({ billingPeriodId: 1 });
BillingAuditLogSchema.index({ userId: 1 });
BillingAuditLogSchema.index({ action: 1 });
BillingAuditLogSchema.index({ createdAt: 1 });
BillingAuditLogSchema.index({ candidateId: 1 });
BillingAuditLogSchema.index({ employeeId: 1 });

export default mongoose.model("BillingAuditLog", BillingAuditLogSchema);

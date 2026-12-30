import mongoose from "mongoose";

const AuditLogSchema = new mongoose.Schema({
  userId: String,
  userEmail: String,
  role: String,

  action: String,       // CREATE | UPDATE | DELETE | LOGIN
  entity: String,       // User | Division | Candidate
  entityId: String,

  before: Object,
  after: Object,

  ipAddress: String,
  userAgent: String,
  requestPath: String,
  method: String,

  deviceInfo: {
    browser: String,
    browserVersion: String,
    os: String,
    osVersion: String,
    deviceType: String,   // "mobile" | "tablet" | "desktop"
    deviceVendor: String,
    deviceModel: String,
  },

  location: {
    country: String,
    region: String,
    city: String,
    timezone: String,
    ll: [Number],         // [latitude, longitude]
  },

  createdAt: { type: Date, default: Date.now }
});

// createdAt backs every list/stats query (default sort + the always-applied
// date range filter). The rest back the individual filter dropdowns and the
// exact-match lookups in findByFilter/findByUserIdOrEntityIds
// (getUserTimeline, entity-linked log lookups). Mirrors the indexes on the
// Postgres AuditLog model (prismaSecondary/models/auditLogs.prisma) — keep
// the two in sync if this list changes.
AuditLogSchema.index({ createdAt: -1 });
AuditLogSchema.index({ entity: 1 });
AuditLogSchema.index({ action: 1 });
AuditLogSchema.index({ userEmail: 1 });
AuditLogSchema.index({ userId: 1 });
AuditLogSchema.index({ entityId: 1 });

export default mongoose.model("AuditLog", AuditLogSchema);

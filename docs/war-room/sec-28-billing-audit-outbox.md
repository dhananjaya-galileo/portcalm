# SEC-28: billing audit entries are not lost when the queue is down
Branch: `war-room/sec-28-billing-audit-outbox` (cut from `release/weekly/2026-12-03`). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes
Billing audit entries go to a BullMQ queue and are written to the audit store by the billing audit worker. If the queue write failed (for example Redis down), the entry was only logged as "lost". Now:
- `billing.audit.service.ts`: when the queue write fails, the entry is saved in a new main-database table `BillingAuditOutbox` (same payload, dates as ISO strings). It is logged as "lost" only if that save fails as well.
- `billingAuditOutbox.service.ts` (new): `record()` stores an entry; `drain()` sends the oldest rows (100 at a time) to the queue and deletes each row only after it is queued. If the queue is still down it records the error on the row, stops, and tries again next time.
- `workers/billingAuditLog.worker.ts`: runs `drain()` at start and every 60 seconds.
- New table `BillingAuditOutbox` (migration `20261212200000_billing_audit_outbox`, additive, no data change). The SQL equals the output of `prisma migrate diff`.

## What this does not change
- The normal path (queue works) is unchanged: no extra database write.
- The entry is still written after the billing change, not inside the billing transaction. The audit store is a second database, so it cannot be part of the same transaction. The new table covers the failure case only.
- Entries the worker gives up on after 5 attempts are still only recoverable from the failed job (7 days), as before.

## Deploy
1. Run `prisma migrate deploy` on the main database (creates the table) before the new backend starts.
2. Restart the process that runs `billingAuditLog.worker` (it is imported by `src/worker.ts`). If that process is not running in an environment, nothing drains the queue there either.

## How to test
- Automated: `cd backend && npm test` (new: `billingAuditOutbox.test.ts`, `billingAuditEnqueueFallback.test.ts`; billing tests 37 of 37 pass).
- By hand (sandbox or local): stop Redis, do a billing action that writes an audit entry (for example update a billing transaction): a row appears in `BillingAuditOutbox`. Start Redis with the worker running: within a minute the row is gone and the entry is in the audit log.

## Risks
- A bulk billing run can write thousands of entries; if the queue is down for all of them, that many rows are stored. They are cleared as the queue recovers.
- Rows hold the same before/after values as the audit entry (NIC, passport, bank fields can appear in them), in the main database, which already holds that data.

## Rollback
Revert the code. Leave the table in place (empty when the queue is healthy). Drop it later with a new migration if wanted.

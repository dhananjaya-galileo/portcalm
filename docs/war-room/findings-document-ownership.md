# Document Ownership: Findings & Notes

## Branch Dependency
- This branch (`war-room/document-ownership`) depends on code in `war-room/auth-hardening`.

**Clarification (5 Dec):** this is an environment effect, not a code dependency. `JWT_REFRESH_SECRET` is still a required setting on every branch except `war-room/auth-hardening`, which removes the requirement (PP-1191, the secret was never used). If it was deleted from the local `.env` to test auth-hardening, the other branches fail at start-up with "JWT_REFRESH_SECRET missing". Keep the line in `.env` (any value) while testing branches other than auth-hardening: it is harmless on the branch that removed it. This branch builds and passes its 136 tests on its own, and merges with auth-hardening without conflicts.

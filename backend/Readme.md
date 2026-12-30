// ---- Request flow -----//

Route
↓
Middleware
↓
Controller
↓
Audit Log

controller→ Service → Repository

// ---- Encryption -----//

Used for:
NIC
Passport
Bank details

// ---- Login flow -----//

Login
↓
Issue Access + Refresh
↓
API Requests
↓
Access expires
↓
Refresh token endpoint
↓
Rotate refresh token

//------ Security Rules ------//

- Rotate refresh token on every use
- Store hashed refresh token only
- Invalidate on role change / logout
- One device = one refresh token (recommended)

# Visa module – 4 role folders, dynamic status, sidebar, API

Four roles: **Visa Team**, **Visa Team Head**, **POEA Processor**, **Visa Reviewer**.

## Config (single source)

- **`constants/visa.ts`**
  - **VISA_STATUS_CONFIG** – status filters (total, pending, approved, reverted) and API values. Used for dynamic lists and counts.
  - **VISA_SIDEBAR_RAW** – sidebar items (title, href, roles). Sidebar is built from this; visibility is by role.
  - **VISA_ROLE_DASHBOARD_CONFIG** – per-role dashboard label, description, stat cards, and `statsSource` (which API to call).

## APIs (already in `api/`)

- **`api/visa-reviewer`** – `getAllCandidatesByVisaReviewer(status?)`, `approveCandidateByVisaReviewer`, `requestCorrectionByVisaReviewer`. Used by **visa-reviewer** folder.
- **`api/visa-head`** – `getVisaHeadCandidatesByStatus(status?)`, `getVisaCandidateById`, `approveCandidate`, `requestCorrection`, `reviewCandidate`. Used by **visa-team-head** folder.

## Frontend routes – `app/(dashboard)/visa/` (single dashboard, list without stats)

- **page.tsx** – **Single visa dashboard** at `/visa`. Role-based content only (no redirect):
  - Visa Team: 2 cards (Applications, Review Queue)
  - Visa Reviewer: **4 stat cards** (Total, Pending, Approved, Reverted)
  - Visa Team Head: 4 stat cards
  - POEA Processor: 2 cards + POEA queue
- **reviewer/page.tsx** – Redirects to **/visa/reviewer/total** (list). No separate reviewer dashboard.
- **reviewer/[filter]/page.tsx** – Reviewer list view: **no stats cards**, only “Back to Dashboard” + page title + list.
- **reviewer/[filter]/[id]/page.tsx** – Reviewer application detail.
- **team/page.tsx**, **poea/page.tsx** – Optional deep links; main dashboard is `/visa`.
- **team-head/page.tsx** – Redirects to **/visa/team-head/total** (list). No separate team-head dashboard.
- **team-head/[filter]/page.tsx** – Team Head list: **no stats cards**, only “Back to Dashboard” + title + list (wrapped in `VisaTeamHeadListLayout`).
- **team-head/[filter]/[id]** – Team Head detail.
- **applications/** – List only; **applications/[id]** redirects to **reviewer/total/[id]**.
- **update-visa-details/[id]** – Update visa details (team-head flow).

One dashboard at `/visa`; stat cards only there. Sub-pages (e.g. `/visa/reviewer/total`) show data only, no stats.

## UI – 4 role folders only – `components/modules/visa/`

```
visa/
├── visa-team/              # Visa Team – dashboard at /visa/team (onboarding style)
│   ├── VisaTeamDashboardPage.tsx
│   ├── VisaTeamDashboardHeader.tsx
│   ├── VisaTeamStatsCard.tsx
│   ├── VisaTeamView.tsx
│   ├── ApplicationsTable.tsx
│   └── index.ts
├── visa-reviewer/          # Visa Reviewer – dashboard at /visa/reviewer, list at reviewer/[filter]
│   ├── VisaReviewerDashboardOnlyPage.tsx   # Dashboard: header + stats
│   ├── VisaReviewerDashboardPage.tsx      # Wrapper: header + stats (when total) + list
│   ├── ReviewerDashboardHeader.tsx
│   ├── ReviewerStatsCard.tsx
│   ├── ActionButtons.tsx
│   └── pages/ (VisaReviewerTotal, Pending, Approved, Reverted)
├── visa-team-head/         # Visa Team Head – dashboard at /visa/team-head
│   ├── ui/ (VisaTeamHeadDashboardPage, StatsOverview, DashboardHeader, …)
│   ├── pages/
│   ├── details/
│   └── update-details/
├── poea-processor/         # POEA Processor – dashboard at /visa/poea
│   ├── PoeaDashboardPage.tsx
│   ├── PoeaDashboardHeader.tsx
│   ├── PoeaStatsCard.tsx
│   └── pages/PoeaProcessingPage.tsx
```

- **visa-team**: Dashboard at `/visa/team` (header + stat cards). Applications table at `/visa/applications`.
- **visa-reviewer**: Dashboard at `/visa/reviewer` (header + stats from API). List at `/visa/reviewer/[filter]` with same header + list.
- **visa-team-head**: Dashboard at `/visa/team-head` (header + stats). List at `/visa/team-head/[filter]`.
- **poea-processor**: Dashboard at `/visa/poea` (header + stat cards + POEA queue table).

## Dynamic behaviour

1. **Status** – Labels and API params come from **VISA_STATUS_CONFIG**. Changing or adding a status is done in config.
2. **Sidebar** – **VISA_SIDEBAR_ITEMS** in `config/sidebar-config.ts` is built from **VISA_SIDEBAR_RAW**. Filtering by current user role is in `getSidebarItemsForRole`.
3. **APIs** – visa-reviewer and visa-team-head use the existing `api/visa-reviewer` and `api/visa-head` for all list and detail data.

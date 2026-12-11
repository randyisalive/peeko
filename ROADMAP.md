# Peeko (formerly NabungYuk / FinSight) — Development Roadmap

This document outlines the planned evolution of **Peeko** (formerly **NabungYuk** and **FinSight Local**) beyond v0.1, organized into progressive milestones while preserving its core principles.

---

## Guiding Principles

1. **Local-First & Private by Default**: All ledgers, debt records, and AI report caches live in local SQLite (`data/finance.db`). Nothing leaves the user's machine except explicit, sanitized summaries sent to their configured **9Router** endpoint.
2. **Exact Financial Math**: All currency values stay in fixed-point integer minor units (`src/lib/finance/`) with deterministic unit tests for every new calculation.
3. **Graceful AI Enhancement**: 9Router powers intelligent analysis and automation, while every core tracking, budgeting, and debt-simulation workflow remains 100% functional offline.
4. **Zero Cloud Lock-In**: Standard formats (SQLite, CSV, JSON, OpenAI-compatible HTTP APIs, Docker) ensure full data ownership and portability.

---

## Status Legend

- `[x]` Implemented in v0.1
- `[ ]` Planned

---

## Baseline (v0.1 — Current)

- [x] Executive Dashboard with Safe-to-Spend (monthly/weekly/daily) & cash-flow charts
- [x] Income, Expense & Transfer tracking with category budgets and recurring schedules
- [x] RFC-4180 CSV import/export + 9Router auto-categorization
- [x] Loan & Debt Manager with amortization schedule and Avalanche vs. Snowball simulator
- [x] Savings Goals, 3/6/12-month Emergency Fund Runway, and Net Worth accounts
- [x] 9Router AI Advisor (sanitized JSON preview drawer, monthly breakdown, streaming What-If chat, cached reports)
- [x] Docker & Docker Compose support (`Dockerfile`, `docker-compose.yml`)

---

## Phase 1 — v0.2: Daily Usability & Data Portability (Completed)

Focus: Reduce daily data-entry friction and make switching between banks, currencies, and backups effortless.

- [x] **Custom Category Manager UI**
  - Create, rename, recolor, and archive custom expense/income categories directly from `/transactions` (backed by existing `/api/categories` endpoints).
- [x] **Split Transactions**
  - Divide a single receipt (e.g., supermarket run) across multiple categories (`Groceries` + `Household` + `Dining`) while keeping one account debit.
- [x] **Recurring Auto-Post & Due Alerts**
  - Optional toggle on recurring rules to auto-create pending transactions on due dates and surface overdue reminders on the Dashboard.
- [x] **Bank CSV Mapping Presets & OFX/QIF Import**
  - Save column-mapping profiles per bank (e.g., Chase, BCA, Mandiri, Revolut) and add OFX/QIF statement parsing.
- [x] **One-Click SQLite Backup & Restore**
  - Export/import a full `.db` or JSON snapshot from **Settings** (`/settings`) with schema-version validation.
- [x] **Per-Account Multi-Currency Support**
  - Assign a currency per account (e.g., USD checking + IDR savings) with manual or cached FX rates rolled up into a unified base-currency Net Worth.

---

## Phase 2 — v0.3: Deeper Financial Analytics & Planning (Completed)

Focus: Longer-horizon visibility across investments, credit cards, taxes, and cash-flow forecasting.

- [x] **3–12 Month Cash-Flow Forecaster**
  - Project future account balances month-by-month using recurring income, fixed bills, scheduled loan payoffs, and planned goal contributions.
- [x] **Credit Card Statement & Utilization Tracker**
  - Track statement closing dates, grace periods, credit limits, and utilization % per card (alerting above 30% utilization).
- [x] **Investment & Asset Allocation Module**
  - Track holdings (ETFs, stocks, bonds, crypto, property), cost basis vs. market value, and target vs. actual asset allocation charts.
- [x] **Subscription Creep & Price-Hike Detector**
  - Automatically flag recurring charges whose amount increased compared to previous months or duplicate same-month charges.
- [x] **Tax-Deductible Tagging & Annual Summary**
  - Mark transactions as tax-deductible / reimbursable and generate a year-end PDF/CSV summary grouped by category.
- [x] **What-If Scenario Sandbox (Deterministic)**
  - Interactive sliders for *"Income change % / New loan / Extra savings"* showing immediate impact on Safe-to-Spend, Emergency Runway, and DTI without needing an LLM call.

---

## Phase 3 — v0.4: Smarter 9Router AI Workflows (Completed)

Focus: Leverage 9Router's multi-model routing, combos, and token-saving features for specialized financial tasks.

- [x] **Per-Task Model Routing**
  - Configure separate 9Router model/combo overrides in Settings: fast/cheap model for CSV categorization vs. reasoning model for Monthly Breakdown & What-If Advisor Chat.
- [x] **Receipt OCR & Auto-Entry**
  - Upload a receipt photo or PDF and send it to a vision-capable model via 9Router to pre-fill date, merchant, line items, amount, and category.
- [x] **Month-over-Month AI Variance Reports**
  - Include previous month deltas in the sanitized payload so 9Router highlights *why* spending shifted rather than analyzing a single month in isolation.
- [x] **Actionable AI Budget Proposals**
  - Allow the Monthly Breakdown card to output structured budget cap adjustments (`categoryId`, `suggestedMonthlyBudget`) with a **"Preview & Apply"** button.
- [x] **AI Usage & Token Ledger**
  - Track prompt/completion tokens and latency per 9Router call locally so users can monitor cost and token efficiency over time.

---

## Phase 4 — v1.0: Security, Sync & Quality Automation (Completed)

Focus: Harden local security, enable mobile/tablet convenience, and automate full-stack verification.

- [x] **Optional Local PIN / Passphrase Lock**
  - Session lock screen for shared machines or LAN-hosted Docker deployments, plus optional encrypted backup archives.
- [x] **PWA & Mobile Quick-Entry View**
  - Web app manifest + responsive bottom-bar quick-expense entry optimized for mobile browsers on a local network.
- [x] **Self-Hosted Sync / Backup Targets**
  - Scheduled encrypted snapshots to WebDAV, S3-compatible storage (MinIO/R2), or a local Syncthing folder.
- [x] **Automated E2E & Migration Test Suite**
  - Playwright end-to-end tests covering core user flows (transaction creation, CSV import, loan payment balance updates, Safe-to-Spend recalculation) in GitHub Actions CI.
- [x] **Versioned Drizzle Migrations**
  - Transition from `CREATE TABLE IF NOT EXISTS` bootstrap to versioned Drizzle migrations (`drizzle-kit migrate`) for seamless upgrades between releases.

---

## Phase 5 — v1.1: Everyday Polish, Rules & Offline-First Speed (Completed)

Focus: Make daily tracking faster with zero-token local automation, smoother onboarding, and true offline mobile entry.

- [x] **Local Auto-Categorization Rules (Zero-AI)**
  - Create reusable merchant/keyword rules (e.g., `"Starbucks" → Dining`, `"Spotify" → Subscriptions`) that auto-assign category, account, and tags instantly on manual entry and CSV/OFX import without calling 9Router.
- [x] **Bulk Transaction Actions & Duplicate Guard**
  - Multi-select rows in `/transactions` to bulk-recategorize, bulk-tag, mark tax-deductible, or delete, plus automatic duplicate warnings during bank statement imports.
- [x] **Budget Rollover & Paycheck Planner**
  - Optional category rollover (carry leftover budget into next month for irregular spending) and a simple paycheck allocation view alongside Safe-to-Spend.
- [x] **True Offline Mobile Queue (Service Worker + IndexedDB)**
  - Cache the app shell and queue quick mobile entries offline so expenses logged away from home sync automatically to local SQLite once back on LAN/VPN.
- [x] **Plain-English First-Run Onboarding Wizard**
  - Guided 3-step setup for new users: choose currency, add starting accounts, and pick a starter budget template (Solo, Family, Freelancer) instead of an empty screen.
- [x] **Command Palette & Keyboard Shortcuts (`Cmd/Ctrl + K`)**
  - Instant search across transactions, accounts, loans, and goals, plus single-key shortcuts for quick-add and navigation on desktop.

---

## Phase 6 — v1.2: Historical Wealth, Shared Ledgers & Automated Feeds (Completed)

Focus: Long-term wealth tracking, household/side-business separation, and optional hands-free updates.

- [x] **Monthly Net Worth & Debt History Snapshots**
  - Store automatic end-of-month snapshots in SQLite to chart real Net Worth, Debt Paydown, and Savings Rate trends across months and years.
- [x] **Optional Live FX & Investment Price Sync**
  - Opt-in refresh for currency exchange rates and stock/ETF/crypto prices from public endpoints, with manual offline overrides always preserved.
- [x] **Multi-Profile / Household Workspaces**
  - Switch between separate local ledgers (e.g., *Personal*, *Household*, *Freelance*) with isolated budgets and an optional combined overview.
- [x] **Reimbursements & IOU Tracker**
  - Track shared bills or work expenses owed back to you so reimbursed spending does not skew your real monthly budget.
- [x] **Background Auto-Backup Scheduler**
  - Built-in cron runner for Docker/self-hosted deployments to automatically run WebDAV, S3, or local folder backups on a schedule with last-run status alerts.

---

## Phase 7 — v1.3: Statement Reconciliation & Month-End Review (Completed)

Help users match their FinSight records to bank and credit card statements and resolve differences before reviewing the month.

- [x] **Icons for categories, lenders, and transactions**
  - Use local Lucide and SVG icons to help identify entries at a glance. Show the GoPay mark for GoPay lenders, a dumbbell for gym transactions, and general-purpose icons for names FinSight does not recognize.
- [x] **Statement matching**
  - Reuse the existing CSV, OFX, and QIF parsers to suggest matches against entries in the selected account and workspace. Start with signed amounts in the account currency and nearby dates. Let users confirm uncertain matches, enter missing transactions through the existing form, and undo a match. Match split transactions at the parent transaction amount and transfers at the amount posted to the selected account.
- [x] **Balance checks**
  - Let users enter a statement end date and closing balance, then show the difference between that balance and the balance accounted for by cleared entries. Calculate the difference in integer minor units in the account currency. Save reconciliation progress locally so users can resume a review and see when a later edit or deletion affects a completed review.
- [x] **Month-end checklist**
  - Show which accounts still need a statement review, which imported rows remain unmatched, and which reconciled balances need another look. Link each item to the relevant account or transaction view and keep the checklist scoped to the active workspace.

Verify that reimporting a statement never creates another copy of an already matched entry. Cover split transactions, both sides of transfers, refunds, and workspace isolation with focused tests. Exercise statement import through balance review in Playwright and check the review flow in light and dark modes at widths from 360px to 412px.

---

## Phase 8 — v1.4: Receipts Vault, Monthly Budget Overrides & Annual Insights (Completed)

Focus: Close the loop between daily receipts, irregular monthly budgets, and year-end financial reviews while keeping all data local, private, and verifiable in integer minor units.

- [x] **Local Receipt & Document Vault**
  - Save receipt photos, invoices, and warranty PDFs locally (`./data/attachments/<profileId>/`) linked via a new `attachments` table rather than discarding files after 9Router Receipt OCR.
  - Provide inline lightbox/PDF preview from transaction and loan details, filter transactions by *"Has receipt"* / *"Missing receipt (tax-deductible)"*, export a **Year-End Tax ZIP** alongside the CSV/PDF summary, and optionally include attachments in encrypted `.enc.json` backups and self-hosted sync targets.
- [x] **Per-Month Budget Overrides & Seasonal Planning**
  - Add a `category_budget_overrides` table (`profileId`, `categoryId`, `month`, `amount`) to adjust individual months (holidays, travel, annual bills) without altering the baseline `monthlyBudget` on `categories`.
  - Support one-click *"Copy previous month's overrides"*, visual indicators in `/transactions` for overridden vs. baseline budgets, and deterministic budget resolution across `src/lib/finance/safe-to-spend.ts` and `src/lib/finance/rollover.ts` per workspace.
- [x] **Annual & Custom-Range Financial Review (Year-in-Review)**
  - Add a YoY / YTD / custom-range review view in `/analytics` featuring a Net Worth waterfall (starting balance → income → expenses → debt paydown → market/FX change → ending balance), top merchants, fastest-growing categories, 12-month savings-rate trajectory, and full-year realized vs. budgeted variance.
  - Include a print/PDF stylesheet for offline archiving and an optional sanitized annual summary prompt for 9Router.
- [x] **Unified Alerts Center & Self-Hosted Webhooks**
  - Consolidate existing signals (overdue recurring bills, >30% credit card utilization, subscription price hikes, unreconciled statements, failed auto-backups) into a dismissible header Alerts Drawer with deep links and user-configurable threshold rules.
  - Add strictly opt-in webhook delivery (disabled by default) for **ntfy**, **Gotify**, or generic webhook URLs on Docker/LAN deployments.
- [x] **Trash / Undo Safety Net & Data Health Check**
  - Support 30-day soft-delete and undo recovery (including bulk deletes) with automatic account balance recalculation and impacted statement review flagging before permanent purge.
  - Add a Data Health panel in `/settings` surfacing uncategorized transactions, orphaned transfer legs, stale FX rates, and a one-click SQLite integrity check + `VACUUM`.

Cover monthly budget override resolution, rollover interaction, YoY waterfall math, and soft-delete balance restoration in integer minor units with unit tests, verify new tables and workspace isolation with Drizzle migration tests, exercise receipt attach/export, monthly override, and trash restore flows in Playwright, and check form alignment and responsive layouts in light and dark modes at widths from 360px to 412px.

---

## Phase 9 — v1.5: Update Notices, Mobile Polish & User Bug Reporting (Completed)

Focus: Keep users informed about new releases, deliver a refined mobile experience across small screens, and provide a direct user-to-admin bug reporting and triage workflow.

- [x] **In-App Update Notice & Release Changelog**
  - Show a dismissible *"What's New"* update banner/modal when a new app version ships, tracking each user's last-seen version in PostgreSQL so dismissed notices do not reappear until the next release, with a *"What's New / Changelog"* section in `/settings`.
- [x] **Enhanced Mobile Responsiveness & Touch Ergonomics**
  - Audit and polish every page (`/`, `/transactions`, `/loans`, `/savings`, `/analytics`, `/ai-advisor`, `/settings`, and `/login`) at widths from `360px` to `412px` in both light and dark modes.
  - Ensure stacked headers/filter bars, responsive cards and tables, minimum `44px` touch targets, comfortable modal/drawer scrolling, and zero horizontal overflow (`scrollWidth <= innerWidth`).
- [x] **User Bug Report Submission**
  - Add an accessible *"Report a Bug"* trigger in the sidebar footer, mobile navigation drawer, and `/settings` opening a lightweight form for signed-in users.
  - Let users submit a title, severity/category, reproduction steps, and optional screenshot attachment while automatically capturing safe non-sensitive context (current route, viewport size, app version, user agent) into a PostgreSQL `bug_reports` table linked to the reporter's `userId`.
- [x] **Admin Bug Report Inbox & Notifications**
  - Protect admin routes and views with an `ADMIN_EMAILS` environment variable allowlist so only authorized admin accounts can access them (`403` for non-admin users).
  - Provide an Admin Bug Reports Inbox showing incoming reports, status filtering (`open`, `in_progress`, `resolved`, `closed`), screenshot previews, reporter metadata, admin notes, status updates, and optional instant webhook/notification alerts when a new bug report is submitted.
- [x] **About & Support Section**
  - Add a clear *"About FinSight"* section in `/settings` (and accessible from the app footer/menu) explaining what the app is about, displaying the current app version, and showing how to contact support via email (`mailto:` / configurable `NEXT_PUBLIC_SUPPORT_EMAIL`).

Verify admin-only route authorization (`403` for non-admins), per-user update-notice dismissal persistence, bug report attachment storage isolation, and Playwright checks covering bug submission, admin status updates, and mobile responsive layouts (`360px`–`412px`) in light and dark modes.

---

## Phase 10 — v1.6: User Feature Requests & Product Insights (Completed)

Focus: Collect structured feature ideas from users so product updates are guided by real demand, while giving admins clear insights and status triage tools.

- [x] **Feature Requests PostgreSQL Table & API (`0002_feature_requests`)**
  - Add a `feature_requests` table (`id`, `user_id` cascade FK, `requester_email`, `requester_name`, `title`, `area`, `priority`, `use_case`, `page_path`, `app_version`, `status`, `admin_notes`, `created_at`, `updated_at`) with indexes on `(user_id)` and `(status, created_at)`.
  - Provide `GET` / `POST /api/feature-requests` (scoped to the authenticated user) and `ADMIN_EMAILS`-gated `GET /api/admin/feature-requests` and `PATCH` / `DELETE /api/admin/feature-requests/[id]` (`403` for non-admins), plus optional webhook notifications via `ADMIN_FEEDBACK_WEBHOOK_URL` (or `ADMIN_BUG_WEBHOOK_URL`).
- [x] **User Feature Request Modal & Status Tracking**
  - Add a **Request a Feature** modal accessible from the sidebar footer, mobile navigation drawer, and the **About FinSight & Support** section in `/settings`.
  - Capture idea title, product area (`budgeting`, `transactions`, `analytics`, `ai_coach`, `mobile`, `integrations`, `general`), priority (`nice_to_have`, `important`, `must_have`), and problem/use-case description, plus a collapsible *"My Feature Requests"* list showing status (`submitted`, `under_review`, `planned`, `shipped`, `declined`) and admin notes.
- [x] **Admin Product Insights & Triage Tab**
  - Expand `/admin/bugs` (labeled **Admin Feedback**) with a **Bug Reports** | **Feature Requests** tab switcher.
  - Display aggregated insights (`countsByStatus`, `countsByArea`, `countsByPriority`, top requested areas), status/area filters, inline status updates, editable admin notes, and confirmation-guarded deletion.
- [x] **AI-Ready Bug & Feature Report Export**
  - Add an admin-gated export endpoint (`GET /api/admin/feedback/export`) plus **Copy for AI Agent (Markdown)** and **Download Markdown / JSON** actions inside the Admin Feedback header.
  - Respect active filters (`type=bugs|features|all`, status, area) and format structured prompt-ready Markdown (summary counts, severity/priority, route, viewport, version, reproduction steps / use case, and admin notes) so you can paste or attach reports straight into an AI coding agent.

Verify schema migration (`0002_feature_requests`), `403` admin authorization enforcement, user feature submission and status tracking, AI-ready Markdown/JSON feedback export, admin insights/triage flows in Playwright, and responsive layouts across `360px`–`412px` viewports in light and dark modes.

---

## Bug Fix Release — v1.6.1: Google Drive Sync, Shell Stability & Multi-Currency Transfers (Completed)

Focus: Resolve high- and medium-severity bugs reported in v1.6.0 across Google Drive backup OAuth connection, sticky navbar/sidebar stability when opening modals or Radix dropdowns, and multi-currency transfer handling.

- [x] **BUG-3 (High) — Fix Google Drive Backup Connect Flow (`/settings`)**
  - Audit and fix the Google Drive OAuth connection flow when entering Google Drive backup credentials and clicking **Connect Google Drive** (`src/app/settings/page.tsx`, `src/app/api/sync/google-drive/auth/route.ts`, `src/app/api/sync/google-drive/callback/route.ts`, `src/app/api/sync/google-drive/status/route.ts`, `src/lib/sync/google-drive.ts`).
  - Ensure redirect URI resolution, OAuth state cookie/session verification, credential/passphrase validation, and callback error/success feedback work reliably without silent failures or broken redirects.
- [x] **BUG-2 (Medium) — Prevent Navbar & Sidebar Shift on Modal / Radix Dropdown Open**
  - Eliminate position and layout shifts of the desktop sidebar (`<aside>`) and top navbar (`<header>`) when opening modals (`AnimatedModal`) or Radix UI dropdowns (`RadixSelect`) across `/settings` and all app routes (`src/components/AppShell.tsx`, `src/app/globals.css`, `src/components/MotionPrimitives.tsx`, `src/components/form/RadixSelect.tsx`).
  - Stabilize body scroll-locking (`document.body.style.overflow` and `body[data-scroll-locked]`), scrollbar gutter compensation, and sticky/fixed shell positioning so shell chrome stays stationary.
- [x] **BUG-1 (Medium) — Align Transfer Transaction Currency with Source ("From") Account (`/transactions`)**
  - Update `TransactionModal` (`src/components/TransactionModal.tsx`) so that in **Transfer** mode the amount input currency, label, and formatting dynamically follow the selected **From Account**'s currency (e.g., USD when transferring from a USD account, and vice versa), and show account currencies in account selectors.
  - Update transfer display in `/transactions` (`src/app/transactions/page.tsx`) and cross-currency balance updates in `src/lib/finance/ledger.ts` (`applyTransactionEffects`) and transaction APIs (`src/app/api/transactions/route.ts`, `src/app/api/transactions/[id]/route.ts`) so source and destination balances update accurately in integer minor units using configured FX rates when transferring between different currencies.

Verify with unit tests covering Google Drive OAuth/state helpers and cross-currency transfer math in integer minor units, plus Playwright checks verifying zero navbar/sidebar bounding-box shift when opening modals and Radix dropdowns at desktop (`1423x740`) and mobile (`360px`–`412px`) viewports and transfer currency switching in `/transactions` across light and dark modes.

---

## Redesign Track — v0.1-redesign: NabungYuk Brand, Design System & UI/UX Audit

Branch: `redesign/nabungyuk`  
Focus: Presentation-layer rebrand from **FinSight** to **NabungYuk** with full visual, interaction, dark-mode, and responsive polish while keeping all v1.6.1 data models, APIs, OAuth flows, and calculations intact.

### Milestone 1 — Core Rebrand & Page Redesign (Completed)
- [x] **Design System & Brand Assets**: `--ny-*` light/dark tokens (`globals.css`), `Fredoka` + `Plus Jakarta Sans` (`next/font/google`), Eye-Coin SVGs/PWA icons/manifest, `ny/*` primitives (`EyeLogo`, `HeroEye`, `CoachEye`, `useTween`, `useBurst`, `ui.tsx`), and form controls (`src/components/form/*`).
- [x] **Shell, Modals & Brand Copy**: 210px ink sidebar, pill top bar, mobile bottom bar, all global drawers/modals, and user-visible `FinSight` → `NabungYuk` copy updates (preserving legacy `finsight-backup-*.json` import compatibility and internal identifiers).
- [x] **All 8 Core Pages + Admin Inbox**: Redesigned `/login`, `/`, `/transactions`, `/loans`, `/savings`, `/analytics`, `/ai-advisor`, `/settings`, and `/admin/bugs` without removing any existing features.
- [x] **First-Pass Interaction & Chart Fixes**: Scoped `.ny-press` hover shadows by surface tone, fixed `AnimatedTabs` / sidebar `<nav>` clipping and horizontal scrollbars, added high-contrast `:focus-visible` rings on guava surfaces, unscaled `CategorySpendBar` focus buttons, and fixed flat/negative `NetWorthTrendChart` Y-axis domain + downward area fill.

### Milestone 2 — Secondary Views & Modal UI/UX Audit (Completed)
- [x] **Secondary Tab Audit (Light & Dark, Desktop & 360px–412px)**:
  - Audited all non-default tabs on `/transactions` (Monthly Budgets, Bills & Subscriptions, Auto-Sort Rules, Statement Review), `/analytics` (Year-in-Review, What-If Calculator, Subscriptions, Tax List), `/ai-advisor` (Ask AI, Saved Checkups, AI Activity), and `/admin/bugs` (Feature Requests insights/triage); aligned `Monthly Budgets` card bottoms and improved disabled button clarity in `StatementReview`.
- [x] **Modal, Drawer & Popover Alignment Audit**:
  - Inspected `TransactionModal` (Expense, Income, Transfer currency preview), `TrashDrawer`, `AlertsDrawer`, `CommandPalette`, `OnboardingWizard`, `BugReportModal`, and `FeatureRequestModal` across `1440px` and `360px` in Dark Mode; verified zero shell shift (`<header>`, `<aside>`) and clean `Escape` dismissal.
- [x] **Hover, Focus-Visible & Keyboard Navigation Sweep**:
  - Added `.dark` `--ny-lilac` hover border contrast for secondary/outline buttons, restored `:focus-visible` outlines on `RadixSegmentedControl`, upgraded compact modal/drawer/bulk icon targets (`min-h-10` / `h-10`), and added dark-mode borders on ink surfaces.

### Milestone 3 — Edge-Case Data, Dark-Mode Contrast & Accessibility Hardening (Completed)
- [x] **Extreme Data & Locale Stress Test**:
  - Verified empty states (`0` accounts/transactions) and huge IDR values (`125M`+, 11 long category names, `135%` budgets); fixed `CategorySpendBar` 360px legend overflow (`min-w-0 overflow-hidden`), widened Recharts `<YAxis>` (`54px`) + stripped `.0` compact tick suffixes, and hardened `AnnualReviewSection` tooltips and `baseValue="dataMin"`.
- [x] **WCAG AA Dark-Mode & Token Contrast Pass**:
  - Verified all light & dark token pairs (`>= 4.99:1` across text, muted labels, pink/mint pills, ink/guava CTAs, and lilac icons on dark cards) and made disabled buttons in `StatementReview` legible (`disabled:text-ny-muted disabled:border-ny-line`).
- [x] **Mobile Ergonomics & Fixed Overlay Polish (`360px`–`412px`)**:
  - Added tablet/mobile bottom clearance above `MobileBottomBar` (`sm:pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-8`), upgraded `RadixSegmentedControl` small pills (`min-h-9`), and verified zero horizontal overflow across `360px`, `412px`, `768px`, and `1440px`.

### Milestone 4 — Release Gate & Merge Readiness (Completed)
- [x] **Automated Verification Gate**:
  - Verified zero errors across `npx tsc --noEmit`, `npm test` (11 files, 60/60 tests), `npm run build` (80 static pages), full Playwright E2E suite (`e2e/*.spec.ts`, 13/13 passed across all 7 specs against `Version v1.7.0`), automated multi-route visual/overflow/reduced-motion/legacy-backup QA (`qa-nabungyuk.mjs`: 0 pageErrors, 0 consoleErrors, 0 overflows, 0 stray `FinSight` copy), and static brand/icon hygiene. (Note: `npm run lint` / `next lint` is unsupported in Next.js 16 without ESLint installed.)
- [x] **Documentation & Release Notes**:
  - Bumped version to `1.7.0` (`package.json`, `src/lib/app/releases.ts`, `e2e/phase9.spec.ts`), added the `1.7.0` NabungYuk Redesign release notes to `src/lib/app/releases.ts`, and reconciled `ROADMAP.md` on branch `redesign/nabungyuk` ready for merge into `main`.

---

## Bug Fix Releases — v1.7.1 – v1.7.3: Mobile Modals, Loan Progress, Edit Loan & Font Fallbacks (Completed)

Focus: Resolve triage bugs across mobile modal portals, zero-decimal currency parsing, loan payoff progress calculation, loan editing, and standalone/Docker font resolution.

- [x] **v1.7.1 — Modals, Zero-Decimal `CurrencyInput` & Multi-Currency Linked Payments**
  - Portaled `AnimatedModal` and the mobile navigation drawer into `document.body` and switched CSS entrance animations in `src/app/globals.css` to `backwards` fill without persistent `to` transforms so Edit, Trash, and Add Loan modals open cleanly within `443x764` mobile viewports.
  - Updated `sanitizeCurrencyInput` and `CurrencyInput` for zero-decimal currencies (IDR/JPY) thousands separators (`1.560.770`), converted linked loan/goal effects from account currency to workspace base currency via `resolveBaseCurrencyEffectMinor`, retained linked paid-off loans in `TransactionModal`, guarded `income` transactions from mutating loans, and resolved account currency on loan/goal payment modals.
- [x] **v1.7.2 — Partial Loan Paid-Off Progress, Edit Loan Modal & `CurrencyInput` Focus Fix**
  - Added `calculateLoanPaidOffPct` in `src/lib/finance/loans.ts` and aggregated linked non-income payments in `GET /api/loans` so partial loan payments update `paidOffPct` accurately even when `originalPrincipal` was entered smaller than the initial balance.
  - Added an **Edit Loan / Debt** modal and card action (`PATCH /api/loans/[id]`) on `/loans`, and deferred raw-digit switching in `CurrencyInput` until active `onChange` editing (`editing` state) so pre-filled values do not lose selection and append digits on focus.
- [x] **v1.7.3 — Font Custom Property Fallback Fix**
  - Moved `Fredoka` and `Plus Jakarta Sans` fallbacks inside `var(--font-fredoka, ...)` and `var(--font-jakarta, ...)` in `src/app/globals.css` so `--ny-font-display` and `--ny-font-ui` remain valid when SSR and client CSS `next/font` hash classes differ in standalone/Docker builds.

---

## Phase 11 — v1.8.0: Peeko Rebrand, Peeking Eye-Coin & Wordmark Refresh (Completed)

Focus: Rename **NabungYuk** to **Peeko** ("Peek at your money, stress-free.") with a matching wordmark, peeking Eye-Coin mascot, and regenerated icons while preserving existing ledgers, sessions, CSS tokens, and legacy backup compatibility.

- [x] **Full User-Facing Brand Transition (`NabungYuk` → `Peeko`)**
  - Updated `<title>`, metadata, and PWA manifest (`src/app/layout.tsx`, `public/manifest.json`), `AppShell` sidebar and mobile drawer, `/login` hero and sign-in copy, `/` empty-state coach prompt, `/settings` *"About Peeko & Support"* copy, `BugReportModal` / `FeatureRequestModal`, `DataHealthPanel`, `StatementReview`, webhook test titles, feedback Markdown/JSON exports, and `README.md`.
  - Updated the default support inbox to `support@peeko.app` (`DEFAULT_SUPPORT_EMAIL` in `src/lib/app/releases.ts` and fallback in `docker-compose.yml`), keeping `NEXT_PUBLIC_SUPPORT_EMAIL` overrides intact.
- [x] **Wordmark, Peeking Eye-Coin & Regenerated Icons**
  - Preserved `--ny-*` tokens, `Fredoka`, and `Plus Jakarta Sans`, and added `Wordmark` (`src/components/ny/Wordmark.tsx`) styling `"Peeko"` in `Fredoka` 600 with contrast-aware `"ee"` accents (`text-ny-guava` on dark surfaces, `text-ny-pink-text` on light surfaces).
  - Updated `EyeLogo` and `HeroEye` (`src/components/ny/EyeLogo.tsx`) with a pupil catchlight and a hover `EyeLid` peek-a-boo blink (`@keyframes ny-lid-peek` in `src/app/globals.css`, disabled under `prefers-reduced-motion: reduce`), and regenerated `public/icon.svg`, `public/favicon.svg`, `src/app/icon.svg`, `public/icon-192.png`, `public/icon-512.png`, and `public/apple-touch-icon.png` via `sharp`.
- [x] **Backwards Compatibility & Isolated E2E Verification**
  - Named new backup exports `peeko-backup-*` while continuing to accept legacy `finsight-backup-*` and `nabungyuk-backup-*` JSON snapshots in `/api/backup`, and kept database/Docker/cookie/CSS identifiers unchanged.
  - Added `NEXT_DIST_DIR` support in `next.config.ts` (set to `.next-e2e` in `playwright.config.ts`) so Playwright does not contend with `.next/dev/lock` when a local dev server is running.
  - Verified `npx tsc --noEmit`, `npx vitest run src/lib/` (`11` files, `71` tests passed), `npm run build` (`v1.8.0`), Playwright E2E regression & rebrand suites (`e2e/v171-triage.spec.ts`, `e2e/phase9.spec.ts`, `e2e/v180-rebrand.spec.ts`, `e2e/phase10.spec.ts` — `7` passed on port `3101`), and desktop/mobile (`443x764`) light/dark screenshots.

---

## v1.8.1: No-Login Demo Account Mode (Completed)

Focus: Let visitors explore **Peeko** immediately with zero login or Google OAuth configuration via an isolated sandbox session while preserving strict authentication, admin authorization, and multi-tenant isolation.

- [x] **Isolated Demo Session Endpoint & Cleanup (`POST /api/auth/demo`)**
  - Provision unique ephemeral `@peeko.demo` sandbox users seeded via `loadSampleData` (`onboardingCompleted: true`, `lastSeenVersion: APP_VERSION`), issue 24-hour session cookies (`ENABLE_DEMO_MODE` toggle, enabled by default), delete demo users on sign-out, and prune stale demo users older than 36 hours.
  - Expose `isDemo` on `GET /api/auth/me` and enforce security guardrails: block `ADMIN_EMAILS` admin privileges (`403` on `/api/admin/*`) and disable Google Drive OAuth setup and outbound test webhooks for demo sessions while keeping `src/proxy.ts` and `401` API guards untouched.
- [x] **Login Try Demo & In-App Sandbox Controls**
  - Added **Try Demo Account (No Sign-In)** (plus `/login?demo=1` entry) on `/login`, a `Demo` sidebar/drawer pill, and a compact **Demo Mode** banner in `AppShell` with **Reset Demo Data** and **Exit Demo / Sign In** actions across desktop and mobile (`443x764`) light/dark themes.

---

## v1.8.2: UI, Placement & Mobile Ergonomics Polish (Completed)

Focus: Improve the first-screen experience and make transaction review, settings, and overlays easier to use across desktop and mobile layouts.

- [x] **Dashboard, Login & Transactions Layout Polish**
  - Fixed mobile mascot placement and made sign-in actions visible sooner; replaced duplicate dashboard content with Recent Activity, removed the duplicate transaction action, and added a mobile Filters drawer with a full-width search field.
- [x] **Consistent Overlay and Form Ergonomics**
  - Added close buttons, sticky action footers, and larger touch targets across modals and form controls; aligned Settings goal controls and refined layouts on Loans and Admin Feedback.
- [x] **Responsive Readability & Dark-Mode Contrast**
  - Improved KPI label wrapping, large IDR amount display, modal footer spacing, and contrast across dashboard, login, transactions, loans, and analytics.

---

## v1.8.3: Daily Spending & Transaction Review (Completed)

Focus: Let users review what happened on a specific day with the same clarity they currently get from monthly views, while keeping monthly budgeting and reporting intact.

- [x] **Daily Spending Overview**
  - Added a daily review mode to `/transactions` with a month calendar, date picker, Today/Yesterday shortcuts, previous/next-day navigation, and daily expense, income, refund, transaction-count, and category summaries.
  - The calendar shows spending by day and opens the selected day's transaction list.
- [x] **Daily Spending Preference**
  - Added a per-user setting, enabled by default and saved in PostgreSQL. Users can turn daily review off or on in Settings; monthly spending and transaction records remain available either way.
- [x] **Transactions for the Selected Day**
  - The selected day's list uses the existing account, category, type, receipt, and search filters and supports the existing edit actions. New transactions inherit the selected date.
  - Daily summaries respect the active profile and account currencies, exclude transfers from spending totals, count split expenses once, and show income/refunds separately.
- [x] **Responsive Daily / Monthly Navigation**
  - Added a Monthly/Daily review switch, retained date selection while moving between days and months, and checked the review at 360px and 412px in light and dark modes.

Verification: daily-spending and migration tests pass; `npm run db:migrate`, TypeScript, and the production build pass; both v1.8.3 browser tests pass, including selected-date entry and the per-user preference. Daily summary tests cover minor-unit totals, split transactions, refunds, transfers, multiple currencies, leap-month boundaries, and date navigation.

---

## v1.9.0: Spending Filters & Linked Refunds (Completed)

- **Match filters.** The daily calendar, day summary, and list share the same filters for the viewed month when this option is on. Split totals include only the matching portions.
- **Link refunds to purchases.** Link one or more incoming transactions to a purchase in the same profile and currency. The purchase shows its original amount, refunded amount, and net paid. Links survive Trash and backup restore without changing posted ledger amounts.
- **Saved Spending filters.** Save, apply, rename, and delete filter sets for each profile. Saved filters carry no date and flag unavailable categories or accounts.

Verified with 83 unit and migration tests, five Spending browser tests, TypeScript, and the production build. Browser coverage includes desktop, 360px, and 412px in light and dark modes.

---

## v1.10.0 (Proposed): AI Search — Ask My Records

- [x] **Quick Search entry.** Regular search remains the default. Switch to Ask my records or send typed text using the suggestion in regular search. The live interpreter currently reports that AI Search is unavailable.
- [x] **Development preview.** Try example questions, clarification choices, editable filter chips, and results with separate totals by currency and type. Transfers stay out of spending totals. Results open the read-only transaction editor and return focus to the same result when closed. The preview also covers cancellation, stale responses, empty results, errors, and the return to regular search.
- [ ] **Live interpretation and results.** Connect the typed interpreter to the configured AI provider and validate its output against supported filters. Query only the active profile’s records, define what data is sent to the provider, and keep regular search available when AI is unavailable. Keep the receipt filter labeled **Missing receipt (tax-deductible)**.
- [ ] **Live partial-refund filter.** Sum active linked refunds for each purchase and match purchases where the sum is greater than zero and below the original amount. This filter currently appears only in the development preview.

UI verification: Playwright covered desktop, 360px, and 412px in light and dark modes. The production preview route returned HTTP 404. The UI work required no migration or app version bump.

---

## Contributing / Picking Up Next Items

1. Keep financial math pure and unit-tested under `src/lib/finance/`.
2. Validate all API inputs with `zod` and maintain server-side proxying for all 9Router calls.
3. Run `npm test`, `npx tsc --noEmit`, and `npm run build` before committing changes.
4. For every phase update, review form alignment across the app, including modal forms. Check multi-column rows on desktop and stacked fields at widths from 360px to 412px in both light and dark modes. Verify that adjacent controls line up even when labels wrap or helper text appears, and that forms fit without horizontal scrolling. Fix any misalignment and recheck the affected forms before marking the phase complete.

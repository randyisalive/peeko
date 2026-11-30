# FinSight Local — Future Development Roadmap

This document outlines the planned evolution of **FinSight Local** beyond v0.1, organized into progressive milestones while preserving its core principles.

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

## Phase 5 — v1.1: Everyday Polish, Rules & Offline-First Speed (Planned)

Focus: Make daily tracking faster with zero-token local automation, smoother onboarding, and true offline mobile entry.

- [ ] **Local Auto-Categorization Rules (Zero-AI)**
  - Create reusable merchant/keyword rules (e.g., `"Starbucks" → Dining`, `"Spotify" → Subscriptions`) that auto-assign category, account, and tags instantly on manual entry and CSV/OFX import without calling 9Router.
- [ ] **Bulk Transaction Actions & Duplicate Guard**
  - Multi-select rows in `/transactions` to bulk-recategorize, bulk-tag, mark tax-deductible, or delete, plus automatic duplicate warnings during bank statement imports.
- [ ] **Budget Rollover & Paycheck Planner**
  - Optional category rollover (carry leftover budget into next month for irregular spending) and a simple paycheck allocation view alongside Safe-to-Spend.
- [ ] **True Offline Mobile Queue (Service Worker + IndexedDB)**
  - Cache the app shell and queue quick mobile entries offline so expenses logged away from home sync automatically to local SQLite once back on LAN/VPN.
- [ ] **Plain-English First-Run Onboarding Wizard**
  - Guided 3-step setup for new users: choose currency, add starting accounts, and pick a starter budget template (Solo, Family, Freelancer) instead of an empty screen.
- [ ] **Command Palette & Keyboard Shortcuts (`Cmd/Ctrl + K`)**
  - Instant search across transactions, accounts, loans, and goals, plus single-key shortcuts for quick-add and navigation on desktop.

---

## Phase 6 — v1.2: Historical Wealth, Shared Ledgers & Automated Feeds (Planned)

Focus: Long-term wealth tracking, household/side-business separation, and optional hands-free updates.

- [ ] **Monthly Net Worth & Debt History Snapshots**
  - Store automatic end-of-month snapshots in SQLite to chart real Net Worth, Debt Paydown, and Savings Rate trends across months and years.
- [ ] **Optional Live FX & Investment Price Sync**
  - Opt-in refresh for currency exchange rates and stock/ETF/crypto prices from public endpoints, with manual offline overrides always preserved.
- [ ] **Multi-Profile / Household Workspaces**
  - Switch between separate local ledgers (e.g., *Personal*, *Household*, *Freelance*) with isolated budgets and an optional combined overview.
- [ ] **Reimbursements & IOU Tracker**
  - Track shared bills or work expenses owed back to you so reimbursed spending does not skew your real monthly budget.
- [ ] **Background Auto-Backup Scheduler**
  - Built-in cron runner for Docker/self-hosted deployments to automatically run WebDAV, S3, or local folder backups on a schedule with last-run status alerts.

---

## Contributing / Picking Up Next Items

1. Keep financial math pure and unit-tested under `src/lib/finance/`.
2. Validate all API inputs with `zod` and maintain server-side proxying for all 9Router calls.
3. Run `npm test`, `npx tsc --noEmit`, and `npm run build` before committing changes.

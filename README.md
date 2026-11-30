# FinSight Local — Personal Finance & 9Router AI Advisor

A local-first personal financial analysis web application built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **SQLite (Drizzle ORM + `@libsql/client`)**, and **Recharts**, integrating with your local **9Router** OpenAI-compatible AI gateway.

All financial data stays strictly on your machine in `./data/finance.db`.

---

## Key Features

- **Executive Dashboard (`/`)**
  - Monthly cash-flow KPIs: Income, Expenses, Net Cash Flow, Savings Rate (%), Net Worth, Debt-to-Income (DTI), and Emergency Fund Runway.
  - **Safe-to-Spend Metric**: Automatically calculates `Monthly Income − Fixed Bills − Loan Minimums − Savings Targets − Discretionary Spent`, broken down into remaining **monthly**, **weekly**, and **daily** allowances.
  - Charts: Spending by Category donut chart, 6-month Income vs. Expenses bar chart, and Net Worth area chart.
  - Upcoming Bills & Loan Due Dates + Latest 9Router Insight card.
- **Spending, Budgets & Recurring (`/transactions`)**
  - Fast transaction logging (income, expense, transfer) with tags, private notes, and loan/goal linking.
  - Category budgets with 80% warning & 100% exceeded states.
  - Recurring bills & subscriptions with one-click transaction logging.
  - RFC-4180 compliant **CSV Import & Export** + **9Router Auto-Categorize** for uncategorized rows.
- **Loans & Debt Payoff Manager (`/loans`)**
  - Track loans (auto, mortgage, student, personal, credit card, informal) with APR, due day, and minimum payment.
  - Full **amortization schedule** per loan.
  - Interactive **Debt Avalanche vs. Debt Snowball Payoff Simulator** with extra monthly payment slider and rollover math.
- **Savings Goals, Emergency Fund & Net Worth (`/savings`)**
  - Configurable 3 / 6 / 12-month Emergency Fund Runway tracker.
  - Sinking funds & savings goals with required monthly contribution math and one-click contributions.
  - Asset & liability account management.
- **9Router AI Financial Advisor (`/ai-advisor`)**
  - **Privacy Payload Preview Drawer**: Inspect the exact sanitized JSON and estimated token count before sending anything to 9Router (notes and account numbers are excluded).
  - **Monthly Spend / Save / Debt Breakdown**: Actionable Safe-to-Spend limits, savings allocations, priority loan paydown, 50/30/20 comparison, and top spending leaks, cached locally in SQLite.
  - **Streaming "What-If" Financial Advisor Chat**: Grounded in your live monthly numbers.

---

## Prerequisites

- **Node.js** 20+ (tested on Node v26)
- **npm**
- Optional (for AI features): **[9Router](https://github.com/decolua/9router)** running locally

---

## Quick Start

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment (optional)**
   Copy `.env.example` to `.env.local` if you want to customize defaults:
   ```bash
   cp .env.example .env.local
   ```
   Defaults:
   - `DATABASE_URL=file:./data/finance.db`
   - `NINEROUTER_BASE_URL=http://localhost:20128/v1`

3. **Run the development server**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000). The SQLite database and default categories initialize automatically on first request.

4. **Load Sample Data (Optional)**
   Click **Load Sample Data** on the Dashboard (or in **Settings**) to populate 6 months of realistic transactions, 3 loans, recurring bills, and savings goals.

---

## Setting Up & Connecting 9Router

1. **Install and start 9Router** in a separate terminal:
   ```bash
   npm install -g 9router
   9router
   ```
   By default, 9Router serves an OpenAI-compatible API at `http://localhost:20128/v1`.

2. **Connect in FinSight Local**:
   - Open **Settings** (`/settings`) in the app.
   - Verify **Base URL** is `http://localhost:20128/v1` (or your custom host/port).
   - Enter your 9Router **API Key** if enabled in your 9Router dashboard.
   - Click **Test Connection & Fetch Models** to pull available models/combos from `GET /v1/models`, select one (or type a combo name manually), and click **Save Settings**.

> Note: All 9Router requests are proxied server-side through Next.js API routes (`/api/ai/*`), keeping credentials off the browser and avoiding CORS issues. If 9Router is offline, all budgeting, loan simulation, and tracking features continue working normally.

---

## Running with Docker

1. **Build and start the container**:
   ```bash
   docker compose up --build -d
   ```
   Open [http://localhost:3000](http://localhost:3000).

2. **Data Persistence**:
   - The SQLite database (`finance.db`) is persisted in the `finance_data` Docker volume mounted at `/app/data`.
   - To store the database directly in a local `./data` folder instead, swap the volume line in `docker-compose.yml` to `./data:/app/data`.

3. **Connecting to Host 9Router from Docker**:
   - `docker-compose.yml` sets `NINEROUTER_BASE_URL=http://host.docker.internal:20128/v1` and maps `host.docker.internal:host-gateway` so the container can reach a `9router` process running on your host machine.
   - If you previously saved `http://localhost:20128/v1` in Settings, update the **Base URL** in **Settings** (`/settings`) to `http://host.docker.internal:20128/v1`.

---

## Testing, Migrations & Production Build

- **Run unit & migration tests (Vitest)**:
  ```bash
  npm test
  ```
- **Run Playwright E2E suite**:
  ```bash
  npm run test:e2e
  ```
- **Apply versioned SQLite migrations manually**:
  ```bash
  npm run db:migrate
  ```
- **Type-check**:
  ```bash
  npx tsc --noEmit
  ```
- **Production build & start**:
  ```bash
  npm run build
  npm start
  ```

### Security, Encrypted Backups & Self-Hosted Sync
- **Local PIN / Passphrase Lock**: Enable under **Settings** (`/settings`) to protect LAN or shared deployments with an `HttpOnly` signed session cookie.
- **AES-256-GCM Encrypted Backups**: Provide a passphrase in **Settings → Local Data, Backups & Encryption** to download or restore `.enc.json` snapshots.
- **Self-Hosted Sync Targets**: Push encrypted or plaintext backups to a local/Syncthing folder, WebDAV share, or S3-compatible bucket (MinIO / Cloudflare R2).
- **Per-Task 9Router Models**: Configure separate Fast (CSV categorization), Reasoning (monthly breakdown & chat), and Vision (Receipt OCR) models/combos in **Settings**.

---

## Roadmap

See [ROADMAP.md](./ROADMAP.md) for planned features across upcoming milestones (v0.2–v1.0).

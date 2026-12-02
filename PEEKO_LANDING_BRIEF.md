# Peeko — Landing Page & Brand Design Brief (v1.8.1)

> **Purpose of this document:** Give this Markdown file directly to an AI design/coding agent so it can build a high-converting, brand-accurate public landing page for **Peeko** where visitors can explore the product and **book a live demo** (or jump straight into the no-login sandbox).

---

## 1. Executive Summary & Landing Page Goal

- **Product:** **Peeko** — a local-first, stress-free personal finance workspace & optional AI money coach (`v1.8.1`).
- **Core Value Proposition:** Most finance apps overwhelm people with spreadsheets, bank-scraping credentials, or financial guilt. Peeko answers one daily question immediately: ***"What's safe to spend today?"*** — while keeping every transaction, budget, loan schedule, and savings goal private and under the user's control.
- **Target Visitors:**
  - **Individuals & Households** who want a calm, clear daily allowance without spreadsheet fatigue.
  - **Privacy-Conscious & Self-Hosting Users** who dislike cloud lock-in and want local storage, encrypted backups, and optional local AI via 9Router.
  - **Prospective Clients / Teams / Evaluators** looking for a guided walkthrough, white-glove setup, or custom self-hosted deployment.
- **Primary Conversion Goals:**
  1. **Primary CTA — "Book a Demo":** Open an interactive demo-booking section or modal so prospective clients can schedule a live walkthrough (Name, Email, Use Case, Preferred Date/Time & Timezone, Notes — or an embedded Calendly/Cal.com slot).
  2. **Secondary CTA — "Try Instant Demo (No Sign-In)":** Route visitors to Peeko's built-in 24-hour isolated sandbox (`/login?demo=1`) pre-loaded with sample accounts, transactions, budgets, loans, and savings goals.

---

## 2. Brand Identity, Mascot & Voice

### Core Brand Strings
- **App Name:** `Peeko`
- **Primary Tagline:** `Know what's left to spend.`
- **Subtitle / Meta Description:** `Peek at your money, stress-free. Private personal finance workspace for spending, bills, loans, savings goals, and AI money coaching.`
- **Support / Fallback Contact Email:** `support@peeko.app`

### Wordmark Rules (`Wordmark`)
- Rendered in **`Fredoka`** (`font-weight: 600`, tight letter-spacing) with the two **`ee`** letters accented to evoke a pair of peeking eyes:
  ```html
  <span class="font-display font-semibold tracking-tight">
    P<span class="accent">ee</span>ko
  </span>
  ```
- **Contrast Rule (WCAG AA):**
  - On **light surfaces** (`#FFF8F0` Warm Milk or `#FFFFFF` card): accent `"ee"` with **`#B3243F`** (`--ny-pink-text`) — *never* raw `#FF5C7A` on cream/white for small text, to preserve WCAG AA contrast.
  - On **dark surfaces** (`#1F1B3A` Ink or `#14112A` Dark BG): accent `"ee"` with **`#FF5C7A`** (`--ny-guava`).

### Eye-Coin Mascot SVG (`public/favicon.svg` & `EyeLogo`)
Use this exact geometric Eye-Coin emblem (`viewBox="0 0 100 100"`) for the navbar icon, favicon, and hero accent:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img" aria-label="Peeko">
  <rect width="100" height="100" rx="26" fill="#FF5C7A" />
  <circle cx="50" cy="50" r="38" fill="#FFF8F0" />
  <circle class="ny-pupil" cx="58" cy="59" r="16" fill="#1F1B3A" />
  <circle class="ny-pupil" cx="52.5" cy="53.5" r="4.8" fill="#FFF8F0" />
</svg>
```

- **Signature Micro-Interactions:**
  - **Idle Blink (`.ny-pupil`):** Every `5s`, the pupil + catchlight briefly scale vertically (`scaleY(0.08)` at `95%`) to create a gentle natural blink.
  - **Peek-a-Boo Hover Eyelid (`.ny-lid`):** On hover/focus of the logo SVG, a half-lidded `#FFF8F0` eyelid with a `#1F1B3A` stroke drops down briefly (`0.5s ease-in-out`) and lifts back up.
  - **Optional Cursor Follow:** On desktop hero variants, the pupil can subtly track pointer position (`±8px` clamped) with `transition: transform 0.12s ease-out`.
  - **Reduced Motion:** Disable lid/blink/track animations when `@media (prefers-reduced-motion: reduce)` is active.

### Brand Voice & Anti-Patterns
- **Tone:** Warm, calm, playful, tactile, and transparent. Friendly indie-craft energy with **zero financial guilt** and plain everyday language.
- **DO NOT:**
  - Do **not** use generic purple-to-blue "AI SaaS" gradients, neon dark-glass clichés, or floating 3D crypto/stock-chart tropes.
  - Do **not** use stock photos of people holding credit cards or staring at laptops. Use crisp, interactive custom UI cards built with Peeko's exact tokens.
  - Do **not** write dense corporate fintech walls of text. Lead with numbers, clear visual hierarchy, and scannable chips.

---

## 3. Complete Design System & CSS Tokens

Copy these exact CSS custom properties from Peeko's `src/app/globals.css`:

```css
:root {
  color-scheme: light;
  --ny-guava: #FF5C7A;
  --ny-ink: #1F1B3A;
  --ny-milk: #FFF8F0;
  --ny-mint: #6FE3C1;

  --ny-bg: #FFF8F0;
  --ny-card: #FFFFFF;
  --ny-text: #1F1B3A;
  --ny-muted: #55516B;
  --ny-line: #EFE4D6;
  --ny-field: #E6DAC9;

  --ny-sidebar: #1F1B3A;
  --ny-sidebar-text: #CFCBE6;
  --ny-sidebar-hover: #2D2852;

  --ny-pink-soft: #FFE3E9;
  --ny-pink-text: #B3243F;
  --ny-mint-soft: #D9F7EE;
  --ny-mint-text: #0F6B53;
  --ny-track: #F3E9DC;
  --ny-lilac: #8E88B8;
  --ny-blush: #FFB4C2;

  --ny-radius-card: 22px;
  --ny-radius-field: 14px;
  --ny-radius-pill: 999px;

  --ny-shadow-card: 0 18px 50px rgba(31, 27, 58, 0.08);
  --ny-shadow-lift: 0 16px 32px rgba(31, 27, 58, 0.12);
  --ny-shadow-press: 0 8px 18px rgba(255, 92, 122, 0.3);
  --ny-shadow-press-neutral: 0 6px 14px rgba(31, 27, 58, 0.1);
  --ny-shadow-press-mint: 0 8px 18px rgba(111, 227, 193, 0.28);

  --ny-spring: cubic-bezier(0.34, 1.8, 0.5, 1);
  --ny-out: cubic-bezier(0.2, 0.9, 0.3, 1.15);
}

.dark {
  color-scheme: dark;
  --ny-bg: #14112A;
  --ny-card: #1F1B3A;
  --ny-text: #FFF8F0;
  --ny-muted: #B7B2D6;
  --ny-line: #2D2852;
  --ny-field: #3A3560;

  --ny-sidebar: #0F0C20;
  --ny-sidebar-text: #CFCBE6;
  --ny-sidebar-hover: #1F1B3A;

  --ny-pink-soft: #3A1F33;
  --ny-pink-text: #FF8FA6;
  --ny-mint-soft: #143A33;
  --ny-mint-text: #6FE3C1;
  --ny-track: #2D2852;

  --ny-shadow-card: 0 18px 50px rgba(7, 5, 18, 0.38);
  --ny-shadow-lift: 0 16px 32px rgba(7, 5, 18, 0.5);
  --ny-shadow-press: 0 8px 18px rgba(255, 92, 122, 0.24);
  --ny-shadow-press-neutral: 0 6px 14px rgba(7, 5, 18, 0.42);
  --ny-shadow-press-mint: 0 8px 18px rgba(111, 227, 193, 0.22);
}
```

### Typography
- **Display / Headings:** `Fredoka` (`weight: 600`), fallback `system-ui, sans-serif`.
- **UI / Body Copy:** `Plus Jakarta Sans` (`weights: 500, 700`), fallback `system-ui, sans-serif`.
- **Tabular Numerals:** Apply `font-feature-settings: "tnum" on, "lnum" on;` (`tabular-nums`) to every dollar/IDR figure, percentage, and countdown so numbers never jitter when sliders move.

### Surfaces, Motion & Accessibility
- **Cards:** `border-radius: 22px`, `border: 1px solid var(--ny-line)`, `background: var(--ny-card)`, `box-shadow: var(--ny-shadow-card)`. Hover lift: `transform: translateY(-5px)` + `--ny-shadow-lift`.
- **Inputs & Select Fields:** `border-radius: 14px`, `border: 1px solid var(--ny-field)`, `font-size: 16px` minimum on mobile (`max-width: 639px`) to prevent iOS zoom.
- **Buttons & Pills (`.ny-press`):** `border-radius: 999px`. Hover: `translateY(-1.5px)` + matching `--ny-shadow-press*`. Active: `scale(0.96)`.
- **Accessibility:**
  - All interactive controls must have **`>= 40px`** touch targets on mobile.
  - High-contrast `:focus-visible` ring (`2px solid var(--ny-guava)` with `outline-offset: 2px`; use `--ny-ink` or `--ny-milk` on guava-filled buttons).
  - Full WCAG AA contrast across both light (`#FFF8F0`) and dark (`#14112A`) modes.
  - Respect `@media (prefers-reduced-motion: reduce)` by collapsing animations/transitions.

---

## 4. Core Product Features (Accurate as of v1.8.1)

Only advertise capabilities that genuinely exist in Peeko:

1. **Safe-to-Spend Engine (Flagship Feature)**
   - Formula: `Monthly Income − Fixed Bills − Loan Minimums − Savings Targets − Discretionary Spent`.
   - Breaks the remaining balance into **Monthly**, **Weekly**, and **Daily** safe-to-spend allowances so users know immediately if a purchase fits today's budget.
2. **Executive Dashboard & Visual Analytics**
   - Monthly cash-flow KPIs: Income, Expenses, Net Cash Flow, Savings Rate (%), Net Worth, Debt-to-Income (DTI), and Emergency Fund Runway.
   - Segmented Spending-by-Category visual bar / donut breakdown, 6-month Income vs. Expenses comparison, Net Worth trend area chart, and Upcoming Bills & Loan Due Dates.
3. **Spending, Category Budgets & Recurring Bills**
   - Fast logging for income, expenses, and transfers with tags, private notes, and direct linking to loans or savings goals.
   - Category budgets with **80% warning** and **100% exceeded** threshold alerts.
   - Recurring bills & subscriptions with one-click transaction logging.
   - RFC-4180 compliant **CSV Import & Export** (plus backwards compatibility for legacy backup imports).
4. **Multi-Currency & Zero-Decimal Currency Support**
   - Supports standard decimal currencies (`USD`, `EUR`, etc.) and zero-decimal currencies (`IDR`, `JPY`) with clean thousands-separator parsing and automatic FX conversion on transfers and linked loan/goal payments.
5. **Loans & Debt Payoff Simulator**
   - Tracks auto, mortgage, student, personal, credit card, and informal loans with APR, due day, starting principal, amount left to pay, and minimum payment.
   - Full per-loan **amortization schedule** + interactive **Debt Avalanche vs. Debt Snowball** simulator with extra-monthly-payment slider and rollover math.
6. **Savings Goals, Sinking Funds & Emergency Fund Runway**
   - Configurable **3 / 6 / 12-month** Emergency Fund Runway tracker.
   - Sinking funds & savings goals with required monthly contribution math, one-click contributions, and asset/liability net-worth tracking.
7. **Optional AI Money Coach (Local 9Router Integration)**
   - Connects to a local OpenAI-compatible **9Router** gateway (`http://localhost:20128/v1`) with per-task model selection (Fast for CSV auto-categorization, Reasoning for monthly breakdowns & chat, Vision for Receipt OCR).
   - **Privacy Payload Preview Drawer:** Users inspect the exact sanitized JSON and token count *before* any payload is sent (private notes and account numbers are excluded).
   - **Monthly Spend / Save / Debt Breakdown** & **Streaming "What-If" Financial Chat** grounded in live monthly figures.
   - Works gracefully offline: if 9Router isn't running, every core budgeting, loan, and tracking feature continues working 100%.
8. **Privacy, Security & Self-Hosted Sync**
   - Local-first storage (no forced bank credentials or cloud lock-in).
   - Optional local **PIN / Passphrase Lock** (`HttpOnly` signed session cookie) and **AES-256-GCM Encrypted Backups** (`.enc.json`).
   - Self-hosted sync targets: **Google Drive**, local/Syncthing folder, **WebDAV**, or **S3-compatible buckets** (MinIO / Cloudflare R2).
   - Ready to run via Node.js or **Docker Compose**.
9. **No-Login Instant Demo Mode (`v1.8.1`)**
   - One-click **Try Demo Account** sandbox (`/login?demo=1`) with an isolated 24-hour session pre-loaded with realistic accounts, transactions, budgets, loans, and savings goals (admin routes locked, external webhooks/Drive sync safely disabled).

---

## 5. Landing Page Architecture & "Book a Demo" Flow

Build the landing page with these clear, scannable sections:

1. **Sticky Navbar**
   - Left: Animated Eye-Coin SVG + `Peeko` Fredoka Wordmark.
   - Center links: `Features`, `Privacy`, `How It Works`, `Book a Demo`.
   - Right controls: **Light / Dark Mode toggle** + primary Guava pill CTA **`Book a Demo`** (and optional compact `Try Sandbox` link).
2. **Hero Section (Interactive-First Split Layout)**
   - **Left column:**
     - Eyebrow pill: `Local-First Personal Finance · v1.8.1` (in `--ny-mint-soft` / `--ny-mint-text`).
     - Headline (`Fredoka` 600): **`Know what's left to spend.`**
     - Subheadline (`Plus Jakarta Sans`): *"Peek at your money, stress-free. Track spending, bills, loans, savings goals, and optional local AI coaching — without handing your bank logins to anyone."*
     - **Dual CTAs:**
       - Primary Guava pill (`.ny-press`): **`Book a Live Demo`** (scrolls to `#book-demo` or opens the Demo Booking Modal).
       - Secondary outlined pill: **`Try Instant Sandbox →`** (links to live demo app `/login?demo=1` or previews interactive tour).
     - Subtle trust row underneath: `No bank login required · AES-256-GCM Backups · Docker & Self-Host Ready`.
   - **Right column — Interactive Safe-to-Spend Hero Widget:**
     - A tactile `--ny-card` (`22px` radius) showing live math (`Income − Bills − Loan Mins − Savings Target = Safe-to-Spend`).
     - Visitors can drag 2–3 interactive sliders (e.g., Monthly Income, Fixed Bills, Savings Goal) and toggle **Daily / Weekly / Monthly** pills to watch the Safe-to-Spend number and Mint progress bar update smoothly in real time.
3. **Bento Feature Grid (Custom UI Mockups — Zero Stock Photos)**
   - **Card 1 (Large): Spending & Category Budgets** — Mini category budget bars (Groceries, Dining, Subscriptions) with `80%` warning and `100%` Guava alert pills + CSV import badge.
   - **Card 2: Debt Avalanche vs. Snowball Simulator** — Interactive mini toggle switching between *Avalanche (Save most interest)* and *Snowball (Fastest quick win)* showing months-to-debt-free and interest saved.
   - **Card 3: Emergency Runway & Sinking Funds** — 3 / 6 / 12-month runway pill selector with Mint fill bar and goal cards.
   - **Card 4 (Wide): Optional AI Coach + Privacy Payload Preview** — Side-by-side preview of a friendly AI insight card + a mini sanitized JSON snippet badge (`notes: [excluded]`, `account_no: [excluded]`).
4. **Privacy & Self-Hosting Trust Strip**
   - 4 crisp icon-cards on warm alternating surfaces:
     1. *Local-First Ledger* (your data stays on your machine or self-hosted container)
     2. *AES-256-GCM Encrypted Backups* (portable `.enc.json` snapshots)
     3. *Flexible Sync Targets* (Google Drive, Syncthing, WebDAV, S3 / Cloudflare R2)
     4. *Zero-Login Sandbox* (test everything safely in 1 click)
5. **How It Works (3 Simple Steps)**
   - **Step 1:** *Book a walkthrough or launch locally* (Docker / Node / Live Sandbox)
   - **Step 2:** *Import a CSV or log in seconds* (supports multi-currency & recurring bills)
   - **Step 3:** *Peek at your daily Safe-to-Spend* (and simulate debt payoff or savings runway)
6. **Dedicated "Book a Demo" Section (Plus Optional Modal Trigger)**
   - **Two-column layout inside a highlighted `--ny-card` (`#book-demo`):**
     - **Left column — What happens in a 20-minute Peeko demo:**
       - Personalized walkthrough of Safe-to-Spend, multi-currency setup, and Debt Avalanche vs. Snowball.
       - Live look at local 9Router AI coaching & the Privacy Payload Preview.
       - Q&A on self-hosting (Docker, encrypted backups, Google Drive/WebDAV/S3 sync, or custom setup).
       - Direct fallback link: *"Prefer email? Reach us at `support@peeko.app`."*
     - **Right column — Interactive Booking Form (or Scheduler Embed Slot):**
       - Fields (using `14px` radius `--ny-field` inputs):
         1. **Full Name** (required)
         2. **Work or Personal Email** (required)
         3. **What are you interested in?** (select/pills: *Personal & Household Finance*, *Self-Hosted / Docker Setup*, *Local AI Coach (9Router)*, *Custom Deployment / Partnership*)
         4. **Preferred Date & Time Window + Timezone** (auto-detect browser timezone as default)
         5. **Optional Notes** (*"e.g., IDR currency support, migrating from CSV, family budgeting"*)
       - Submit button: Guava pill **`Request Demo Session`** (with loading spinner + confetti/mint confirmation state showing summary details and a "Try Instant Sandbox while you wait" CTA).
       - *Note for engineering:* Make the form modular so it can submit to a webhook/Formspree/API endpoint or swap cleanly with a Cal.com / Calendly embed.
7. **Compact FAQ Accordion**
   - 4–5 honest questions: *"Do I have to connect my bank account?"* (No — manual/CSV/recurring with zero bank credentials), *"Does Peeko require AI to work?"* (No — 9Router is 100% optional), *"How does Safe-to-Spend work?"*, *"Can I try it before booking a demo?"*, *"Does it support non-USD currencies like IDR or JPY?"*
8. **Footer**
   - Eye-Coin mark + `Peeko` Wordmark + tagline (`Know what's left to spend.`).
   - Quick links: `Features`, `Privacy`, `Book a Demo`, `Live Sandbox`, `GitHub`, `Threads (@peeko)`, `support@peeko.app`.

---

## 6. Instructions & Acceptance Criteria for the Landing Page Agent

- **Recommended Repository & Stack:** Build this as a **standalone static marketing site** in a separate repository (e.g., `peeko-landing` using **Next.js App Router** or **Astro + Tailwind CSS** — or a single-file interactive HTML prototype first for rapid visual review) so it deploys cleanly to Vercel / Cloudflare Pages / Netlify without the main app's database/runtime dependencies.
- **Responsive Design:** Test and verify zero horizontal overflow across **`360px` (mobile)**, **`768px` (tablet)**, and **`1280px–1440px` (desktop)**.
- **SEO & Social Previews (Threads / X / OG):**
  - `<title>Peeko — Know what's left to spend. | Private Personal Finance & AI Coach</title>`
  - Meta description, canonical URL placeholder, and clean `1200×630` Open Graph card layout matching `#FFF8F0` / `#FF5C7A` / `#1F1B3A`.
- **Verification Checklist Before Delivery:**
  - [ ] Light mode (`#FFF8F0`) and Dark mode (`#14112A`) toggle works and preserves WCAG AA text contrast (including `#B3243F` vs `#FF5C7A` on `"ee"` in `Peeko`).
  - [ ] Eye-Coin SVG renders crisply with hover peek-a-boo lid and reduced-motion fallback.
  - [ ] Interactive Safe-to-Spend widget and Debt Simulator toggle respond immediately with `tabular-nums`.
  - [ ] "Book a Demo" form validates inputs, shows clear error/confirmation states, and maintains `>= 40px` touch targets on mobile.

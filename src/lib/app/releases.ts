export const APP_VERSION = "1.9.4";
// Default support inbox for the Peeko brand. The peeko.app domain still needs to be registered;
// set NEXT_PUBLIC_SUPPORT_EMAIL to override in any deployment.
export const DEFAULT_SUPPORT_EMAIL = "support@peeko.app";

export function getSupportEmail(): string {
  const configured = process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim();
  return configured || DEFAULT_SUPPORT_EMAIL;
}

export interface ReleaseNote {
  version: string;
  date: string;
  title: string;
  summary: string;
  highlights: string[];
  userCopy: {
    title: string;
    summary: string;
    highlights: string[];
  };
}

export const RELEASES: ReleaseNote[] = [
  {
    version: "1.9.4",
    date: "2026-12-18",
    title: "Planned Monthly Income & Monthly Plan Workspace",
    summary:
      "Counts scheduled monthly salary from day 1 with Expected, Received, and Pending income tracking, accurate weekly/biweekly/yearly occurrence math, a dedicated /plan Monthly Plan workspace, pre-payday cash gap alerts, zero-based envelope allocation, and a Cash Loan Affordability Simulator.",
    highlights: [
      "Added src/lib/finance/income-plan.ts as a single source of truth for Dashboard, Safe-to-Spend, DTI, 50/30/20 split, forecast, alerts, and Peeko Assistant summaries.",
      "Added Income Recognition Mode (Planned vs Received Only) and bonus/surplus handling (Allocate to Savings vs Add to Safe to Spend) in Settings.",
      "Added /plan Monthly Plan page and monthly_plans table for income overrides, safety buffers, extra savings/debt targets, paid vs due-before-payday commitment status, 3-month reality checks, and zero-based allocation.",
      "Added a Cash Loan Simulator with annuity/effective and flat interest, admin fees, 1-60 month terms, DTI before/after, Max Spending impact, salary allocation, max safe loan by term, amortization schedule, Apply to Plan, and Create Loan without ever recording loan principal as income.",
    ],
    userCopy: {
      title: "Plan your whole month from day 1",
      summary:
        "See your Expected, Received, and Pending income and your true Max Spending allowance even before payday arrives.",
      highlights: [
        "Set your recurring salary once and Peeko keeps your Safe-to-Spend and Projected Left Over steady from the 1st of the month.",
        "Open Monthly Plan to set a safety buffer, see which bills are due before payday, and check for cash gaps.",
        "Switch between Planned and Received Only income modes anytime in Settings.",
        "Simulate a cash loan from Monthly Plan to see if the installment fits your salary and how much it lowers your Max Spending — loan principal is never counted as income.",
      ],
    },
  },
  {
    version: "1.9.3",
    date: "2026-12-14",
    title: "Daily and weekly Peeko PDF reports",
    summary: "Export a selected day or Monday-to-Sunday week of transactions as a real React-PDF document with vector charts, bar graphs, category breakdowns, and transaction tables.",
    highlights: [
      "Daily and weekly PDF reports include KPI cards, category donut and horizontal breakdown bars, cash-flow/7-day trend bar charts, and a detailed transaction ledger.",
      "Live in-modal PDF preview with one-click Download PDF and Open PDF actions.",
    ],
    userCopy: {
      title: "Daily and weekly PDF reports",
      summary: "Download a polished Peeko spending report with charts, bar graphs, and tables for any day or full week.",
      highlights: [
        "Open Daily review in Spending, choose Daily PDF or Weekly PDF, preview your report, and click Download PDF.",
      ],
    },
  },
  {
    version: "1.9.2",
    date: "2026-12-14",
    title: "Confirm backup account removal",
    summary: "Added a confirmation step before removing a Google Drive backup destination.",
    highlights: [
      "Removing a backup destination now requires a clear confirmation, reducing accidental deletion.",
      "The destination stays listed if the delete request fails.",
    ],
    userCopy: {
      title: "Safer backup account removal",
      summary: "Peeko asks before removing a connected backup destination.",
      highlights: ["Cancel the confirmation to keep your Google Drive backup connected."],
    },
  },
  {
    version: "1.9.1",
    date: "2026-12-11",
    title: "Safer test sign-in",
    summary: "Restricted test sign-in to local development and dedicated test accounts.",
    highlights: [
      "Test sign-in is unavailable in production, even if test flags are enabled.",
      "Only @finsight.test addresses and existing test identities can use the local test sign-in.",
    ],
    userCopy: {
      title: "Safer test sign-in",
      summary: "Test sign-in is limited to local development and dedicated test accounts.",
      highlights: ["Real accounts can no longer be opened through test sign-in."],
    },
  },
  {
    version: "1.9.0",
    date: "2026-12-10",
    title: "Spending Filters & Linked Refunds",
    summary: "Use the same filters in the daily calendar and transaction list, link refunds to purchases, and save Spending filters for each profile.",
    highlights: [
      "Daily review reuses the transaction query when Match filters is enabled and totals only the matching portions of split transactions.",
      "Refund links support partial refunds in the same profile and currency, preserve Trash and backup relationships, and leave ledger amounts unchanged.",
      "Saved Spending filters retain the filter settings without a fixed date and report deleted categories or accounts.",
    ],
    userCopy: {
      title: "Find spending faster and keep track of refunds",
      summary: "Filter the daily calendar, save the filters you use often, and see how much you paid after refunds.",
      highlights: [
        "Turn on Match filters to show the same activity in the daily calendar and transaction list.",
        "Link money you got back to the original purchase, even when it comes back in parts.",
        "Save your favorite Spending filters and reuse them on any date.",
      ],
    },
  },
  {
    version: "1.8.4",
    date: "2026-12-10",
    title: "Daily Spending Calendar on Phones",
    summary: "The daily calendar fits narrow screens and keeps transaction icons and totals readable when a day is selected.",
    highlights: [
      "Shortened mobile calendar rows and reduced spacing around the seven-column grid.",
      "Added compact currency totals, a single tap target per date, and full totals for screen readers.",
    ],
    userCopy: {
      title: "See daily spending more clearly on your phone",
      summary: "Tap a date to see its activity. The calendar shows shorter amounts and keeps different currencies on separate lines.",
      highlights: ["Today is underlined, and the selected day keeps its icons and totals visible."],
    },
  },
  {
    version: "1.8.3",
    date: "2026-12-09",
    title: "Daily Spending & Transaction Review",
    summary:
      "Review spending by day with a month calendar, date navigation, category totals, and the transactions recorded for that day. Each user can turn the daily view on or off in Settings.",
    highlights: [
      "Added a daily spending calendar and previous/next-day navigation to the Transactions page, with expense, income, refund, transaction-count, and category summaries grouped by account currency",
      "Added a per-user daily spending preference, enabled by default, persisted in PostgreSQL and managed from Settings",
      "Fixed the documented migration command so Node can apply versioned SQL migrations from the .mjs runner",
      "Reused existing transaction filters and edit actions for the selected day, and made new transactions inherit the selected daily review date",
      "Added integer minor-unit summaries for split transactions, kept transfers out of spending totals, and added date-boundary and multi-currency coverage",
    ],
    userCopy: {
      title: "Review your spending day by day",
      summary:
        "See what you spent on a particular day, review its transactions, or switch back to the monthly view. Turn daily review on or off in Settings.",
      highlights: [
        "Browse the month and choose a day to see its spending and transactions.",
        "See expenses, income, refunds, and category totals in each account’s currency.",
        "Add a transaction from the daily review and it will use the selected date.",
        "Choose whether the daily view appears in Settings. It is on by default.",
      ],
    },
  },
  {
    version: "1.8.2",
    date: "2026-12-03",
    title: "UI, Placement & Mobile Ergonomics Polish",
    summary:
      "Fixes perched Peeko mascot overlap on mobile Dashboard and invisible mascot dome on /login, tightens above-the-fold layout across mobile and desktop, removes duplicate dashboard/CTA clutter, and adds consistent modal close buttons and sticky action footers.",
    highlights: [
      "Anchored the perched PeekoMascot by its bottom rim so speech bubbles never push the mascot down over Safe-to-Spend badges on mobile, and staged Peeko on a high-contrast ink preview card on /login while surfacing mobile sign-in CTAs immediately above the fold",
      "Replaced the duplicate bottom-right Upcoming Due Dates widget on / with Recent Activity, streamlined overdue bill actions inside Bills due soon, removed the duplicate Add Transaction button on /transactions, and added a compact mobile Filters drawer + full-width search bar",
      "Unified Settings goal steppers + inputs into single inline controls, moved Peeko Assistant Clear History next to the activity log, widened the Loans payoff preset row, fixed /admin/bugs export bar wrapping and action separation, and added X close buttons + sticky footers + 44px mobile touch targets across overlays and form controls",
      "Fixed dark-mode surface contrast on the Safe-to-Spend hero, bulk-actions bar, and /login guava Peeko icon; prevented mobile KPI label truncation and mid-number IDR breaks on /loans and /analytics; eliminated modal sticky-footer overlap/bottom gaps; and expanded touch hit areas on info tooltips and checkboxes",
      "Rebranded all AI Money Coach surfaces across the sidebar, Command Palette, Dashboard, /ai-advisor (Peeko Assistant), Transactions, Annual Review, Settings, and feedback options to Peeko as the app mascot and personal money assistant",
    ],
    userCopy: {
      title: "A clearer, easier-to-use Peeko",
      summary: "Peeko is easier to use on phones and computers, with clearer screens and simpler ways to review recent activity.",
      highlights: [
        "See recent transactions on your Overview page.",
        "Use filters to find transactions faster on a phone.",
        "Forms and pop-ups have clearer close and save controls.",
        "Money amounts and labels are easier to read on small screens and in dark mode.",
      ],
    },
  },
  {
    version: "1.8.1",
    date: "2026-12-02",
    title: "No-Login Demo Account Mode",
    summary:
      "Explore Peeko right away without Google OAuth setup via a one-click Try Demo Account sandbox pre-loaded with sample accounts, transactions, budgets, loans, and savings goals.",
    highlights: [
      "Added a Try Demo Account (No Sign-In) action on /login (and /login?demo=1) backed by POST /api/auth/demo (toggleable via ENABLE_DEMO_MODE), issuing isolated 24-hour sandbox sessions with automatic cleanup of expired demo accounts",
      "Added a compact Demo Mode banner with Reset Demo Data and Exit Demo / Sign In controls plus a Demo sidebar badge, while enforcing strict isolation, 403 admin blocks, and disabled Google Drive/outbound test webhook side effects in Demo Mode",
    ],
    userCopy: {
      title: "Try Peeko without signing in",
      summary: "Explore Peeko with a sample account before connecting your own finances.",
      highlights: [
        "Choose Try Demo Account on the sign-in page to look around.",
        "Demo information stays separate from your own account.",
        "Reset the sample information or leave demo mode at any time.",
      ],
    },
  },
  {
    version: "1.8.0",
    date: "2026-12-02",
    title: "Hello, Peeko — New Name & Peeking Eye-Coin",
    summary:
      "The app is now Peeko: a friendly way to peek at what is left to spend. Same private ledger, same features, with a refreshed wordmark, a peeking Eye-Coin mascot, and updated icons and copy. Existing data, sign-in sessions, and older backups keep working.",
    highlights: [
      'Renamed the app to Peeko across the sidebar, mobile drawer, sign-in page, Settings, support email, PWA manifest, exports, and notifications, with a new Fredoka wordmark that accents the "ee"',
      "Refreshed the Eye-Coin mascot with a catchlight and a half-lidded peek-a-boo blink on hover (disabled when reduced motion is preferred) and regenerated the favicon, app icons, and Apple touch icon",
      "New exports are named peeko-backup-*; older nabungyuk-backup-* and finsight-backup-* files still import, and sessions, database, and stored settings are untouched",
    ],
    userCopy: {
      title: "Meet Peeko",
      summary: "The app has a new name, look, and mascot. Your account and saved finances still work as before.",
      highlights: [
        "Look for Peeko across the app and on the sign-in page.",
        "The mascot, app icon, and home screen icon have a fresh look.",
        "Older backup files still work.",
      ],
    },
  },
  {
    version: "1.7.3",
    date: "2026-12-02",
    title:
      "Bug Fixes: Restore Plus Jakarta Sans & Fredoka Font Fallbacks in Standalone Builds",
    summary:
      "Fixes a CSS custom property fallback bug where standalone/Docker builds could lose Plus Jakarta Sans and Fredoka typography and drop back to system/Arial fonts when SSR and CSS next/font variable class hashes differed.",
    highlights: [
      "Moved Fredoka and Plus Jakarta Sans font-family fallbacks inside var(--font-fredoka, ...) and var(--font-jakarta, ...) in globals.css so --ny-font-display and --ny-font-ui remain valid even if the hashed variable class does not match",
    ],
    userCopy: {
      title: "More consistent text in Peeko",
      summary: "Fixed an issue that could make Peeko use different fonts in some installations.",
      highlights: ["Peeko’s usual text style now appears more reliably across installations."],
    },
  },
  {
    version: "1.7.2",
    date: "2026-12-02",
    title: "Bug Fixes: Partial Loan Paid-Off Progress Bar & Edit Loan Modal",
    summary:
      "Fixes partial loan payments leaving the loan card progress bar stuck at 0% paid off and adds an Edit Loan modal so existing loan principal, balance, rate, and schedule details can be corrected directly.",
    highlights: [
      "Updated GET /api/loans and calculateLoanPaidOffPct to derive paid-off progress from the greater of original principal or (current balance + linked non-income loan payments), ensuring partial (e.g., 50%) payments update both Left to Pay and the progress bar accurately",
      "Added an Edit action and modal to /loans cards to update existing loan name, lender, type, starting principal, amount left to pay, interest rate, minimum monthly payment, and due day via PATCH /api/loans/[id]",
      "Fixed CurrencyInput focus-selection handling so replacing pre-filled formatted amounts (e.g., editing an existing IDR loan or transaction) preserves active text selection instead of appending digits",
    ],
    userCopy: {
      title: "Edit loans and track payoff progress",
      summary: "Loan cards now show your payoff progress more clearly, and you can update loan details from the app.",
      highlights: [
        "See how much of a loan you have paid off, including after partial payments.",
        "Edit a loan’s name, balance, rate, payment, and due date from its card.",
        "Replacing a saved amount while editing works as expected.",
      ],
    },
  },
  {
    version: "1.7.1",
    date: "2026-12-02",
    title:
      "Bug Fixes: Mobile Modals, IDR Currency Input & Linked Loan Payments",
    summary:
      "Fixes mobile and desktop modal positioning across Edit Transaction, Trash, and Add Loan flows, corrects thousands-separator input parsing for zero-decimal currencies like IDR, and applies FX conversion when expense transactions count toward loans or savings goals.",
    highlights: [
      "Portaled AnimatedModal and mobile navigation drawer into document.body and removed lingering CSS animation transforms so Edit, Trash, and Add Loan modals open cleanly on mobile and desktop viewports",
      "Fixed CurrencyInput parsing for zero-decimal currencies (IDR/JPY) so dots and commas used as thousands separators (e.g., 1.000.000) convert accurately without shrinking entered amounts",
      "Added automatic FX conversion from account currency to workspace base currency when linked expense transactions update loan balances or savings goal progress, kept already-linked paid-off loans editable, and guarded income transactions from mutating loans",
    ],
    userCopy: {
      title: "Smoother forms and more accurate loan updates",
      summary: "Fixed a few issues with forms, large amounts, and recording payments toward loans or savings goals.",
      highlights: [
        "Transaction and loan forms open more reliably on phones and computers.",
        "Entering large amounts such as 1.000.000 works correctly for Indonesian rupiah and Japanese yen.",
        "Payments update loan and savings goal progress correctly when accounts use different currencies.",
      ],
    },
  },
  {
    version: "1.7.0",
    date: "2026-12-02",
    title: "NabungYuk Rebrand, Design System & Full UI/UX Polish",
    summary:
      "Presentation-layer rebrand from FinSight to NabungYuk featuring the Eye-Coin brand identity, Fredoka and Plus Jakarta Sans typography, unified light/dark token palette, and accessibility and responsive hardening while preserving full compatibility with existing ledgers and legacy FinSight backups.",
    highlights: [
      'New NabungYuk brand identity with the interactive Eye-Coin emblem (<EyeLogo> / <HeroEye> / <CoachEye>), refreshed PWA icons/manifest, and "Know what\'s left to spend." split sign-in experience',
      "Unified --ny-* light and dark design token system with Fredoka display typography and Plus Jakarta Sans UI copy across all 8 core pages, secondary tabs, drawers, and modals",
      "Redesigned Monthly Overview hero gauge, segmented spending-by-category bar, pill navigation tabs, and hardened Recharts axes/tooltips for large IDR values and negative/flat trends",
      "WCAG AA dark-mode contrast, scoped surface-aware hover states, high-contrast :focus-visible keyboard rings, prefers-reduced-motion support, and >= 40px touch targets",
      "Mobile and tablet (360px–768px) bottom-bar clearance and zero-overflow layouts while retaining full backwards compatibility with legacy finsight-backup-*.json imports",
    ],
    userCopy: {
      title: "A refreshed look for Peeko",
      summary: "Peeko’s screens were refreshed with clearer spending summaries and layouts that work better on phones and tablets.",
      highlights: [
        "See what is left to spend on the updated Overview page.",
        "Read charts, labels, and large money amounts more easily.",
        "Use the app more comfortably on small screens.",
        "Your older backup files continue to work.",
      ],
    },
  },
  {
    version: "1.6.1",
    date: "2026-12-01",
    title:
      "Bug Fixes: Google Drive Connect, Shell Stability & Multi-Currency Transfers",
    summary:
      "Fixes Google Drive OAuth backup setup in Settings, prevents navbar and sidebar position shifts when opening modals or dropdowns, and aligns transfer currency and FX balance updates with the selected From account.",
    highlights: [
      "Google Drive backup connection now normalizes folder URLs, resolves Drive redirect URIs reliably, and surfaces inline OAuth errors without losing form inputs",
      "Fixed navbar and sidebar jumping when opening modals or Radix dropdowns by stabilizing root overflow propagation and reference-counted scroll locking",
      "Transfer transactions now follow the selected From account currency, display cross-currency FX previews, and convert destination account credits accurately",
    ],
    userCopy: {
      title: "More reliable backups and transfers",
      summary: "Fixed problems connecting Google Drive backups and moving money between accounts that use different currencies.",
      highlights: [
        "Google Drive setup now gives clearer feedback if something goes wrong.",
        "The app stays in place when you open a menu or form.",
        "Transfers use the currency of the account the money comes from.",
      ],
    },
  },
  {
    version: "1.6.0",
    date: "2026-12-01",
    title: "User Feature Requests, Product Insights & AI-Ready Feedback Export",
    summary:
      "Share feature ideas directly inside NabungYuk, track request status updates from the admin team, view demand insights by product area, and export AI-ready Markdown or JSON reports.",
    highlights: [
      'Built-in "Request a Feature" modal with product area, priority, and My Feature Requests status tracker',
      "Admin Product Insights strip showing top requested areas, priority counts, and triage controls",
      "One-click AI-ready Markdown clipboard copy and .md / .json export for bug reports and feature requests",
    ],
    userCopy: {
      title: "Suggest a feature and follow its progress",
      summary: "Send Peeko a feature idea and check its status later from the app.",
      highlights: [
        "Describe an idea and tell us what would make it useful to you.",
        "Find your submitted ideas and their status in My Feature Requests.",
      ],
    },
  },
  {
    version: "1.5.0",
    date: "2026-12-01",
    title: "Update Notices, Mobile Polish, Bug Reporting & About Section",
    summary:
      "Stay up to date with release highlights, enjoy smoother mobile layouts across small screens, submit bug reports with optional screenshots, and contact support easily.",
    highlights: [
      "In-app release banner & changelog history tracked per account",
      "Mobile responsiveness and touch-target polish for 360px–412px viewports",
      'Built-in "Report a Bug" form with optional screenshot upload & status tracking',
      "Admin Bug Reports Inbox gated by ADMIN_EMAILS allowlist with optional webhook alerts",
      "About NabungYuk & Support section in Settings with app version and support email",
    ],
    userCopy: {
      title: "Stay informed and get help from the app",
      summary: "See what is new, report a problem, and find support details in Settings.",
      highlights: [
        "Read about app updates in the What’s New window.",
        "Send a bug report and include a screenshot if it helps explain the problem.",
        "Find the app version and support email in Settings.",
      ],
    },
  },
  {
    version: "1.4.0",
    date: "2026-11-15",
    title:
      "Multi-User PostgreSQL, Receipts Vault, Budget Overrides & Annual Insights",
    summary:
      "Multi-user Google OAuth login with isolated PostgreSQL ledgers, receipt attachments, monthly budget overrides, Year-in-Review analytics, and Trash recovery.",
    highlights: [
      "Google OAuth 2.0 sign-in with isolated multi-tenant PostgreSQL data",
      "Receipts Vault with inline preview and Year-End Tax ZIP export",
      "Per-month category budget overrides and Year-in-Review waterfall analytics",
      "Alerts Center drawer, 30-day Trash safety net, and Google Drive sync options",
    ],
    userCopy: {
      title: "More ways to manage your finances",
      summary: "Keep your records organized with receipts, flexible monthly budgets, yearly summaries, and a way to recover deleted transactions.",
      highlights: [
        "Attach receipts to transactions and include them in a year-end export.",
        "Set a different budget for a particular month without changing your usual budget.",
        "Review your finances for the year and restore transactions you deleted recently.",
      ],
    },
  },
  {
    version: "1.3.0",
    date: "2026-11-01",
    title: "Statement Reconciliation & Month-End Review",
    summary:
      "Match bank and credit card statements cleanly against ledger entries, verify closing balances, and track month-end completion per account.",
    highlights: [
      "CSV/OFX/QIF statement row matching for transactions, splits, and transfers",
      "Balance difference checks and month-end account checklist",
    ],
    userCopy: {
      title: "Review your records against bank statements",
      summary: "Compare a bank or card statement with your Peeko records and see what still needs attention.",
      highlights: [
        "Match statement entries with transactions you already recorded.",
        "Check your saved balance against the closing balance on a statement.",
        "See which accounts still need a statement review.",
      ],
    },
  },
];

export const LATEST_RELEASE = RELEASES[0];

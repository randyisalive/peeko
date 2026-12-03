export const APP_VERSION = '1.8.2';
// Default support inbox for the Peeko brand. The peeko.app domain still needs to be registered;
// set NEXT_PUBLIC_SUPPORT_EMAIL to override in any deployment.
export const DEFAULT_SUPPORT_EMAIL = 'support@peeko.app';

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
}

export const RELEASES: ReleaseNote[] = [
  {
    version: '1.8.2',
    date: '2026-12-03',
    title: 'UI, Placement & Mobile Ergonomics Polish',
    summary:
      'Fixes perched Peeko mascot overlap on mobile Dashboard and invisible mascot dome on /login, tightens above-the-fold layout across mobile and desktop, removes duplicate dashboard/CTA clutter, and adds consistent modal close buttons and sticky action footers.',
    highlights: [
      'Anchored the perched PeekoMascot by its bottom rim so speech bubbles never push the mascot down over Safe-to-Spend badges on mobile, and staged Peeko on a high-contrast ink preview card on /login while surfacing mobile sign-in CTAs immediately above the fold',
      'Replaced the duplicate bottom-right Upcoming Due Dates widget on / with Recent Activity, streamlined overdue bill actions inside Bills due soon, removed the duplicate Add Transaction button on /transactions, and added a compact mobile Filters drawer + full-width search bar',
      'Unified Settings goal steppers + inputs into single inline controls, moved Peeko Assistant Clear History next to the activity log, widened the Loans payoff preset row, fixed /admin/bugs export bar wrapping and action separation, and added X close buttons + sticky footers + 44px mobile touch targets across overlays and form controls',
      'Fixed dark-mode surface contrast on the Safe-to-Spend hero, bulk-actions bar, and /login guava Peeko icon; prevented mobile KPI label truncation and mid-number IDR breaks on /loans and /analytics; eliminated modal sticky-footer overlap/bottom gaps; and expanded touch hit areas on info tooltips and checkboxes',
      'Rebranded all AI Money Coach surfaces across the sidebar, Command Palette, Dashboard, /ai-advisor (Peeko Assistant), Transactions, Annual Review, Settings, and feedback options to Peeko as the app mascot and personal money assistant',
    ],
  },
  {
    version: '1.8.1',
    date: '2026-12-02',
    title: 'No-Login Demo Account Mode',
    summary:
      'Explore Peeko right away without Google OAuth setup via a one-click Try Demo Account sandbox pre-loaded with sample accounts, transactions, budgets, loans, and savings goals.',
    highlights: [
      'Added a Try Demo Account (No Sign-In) action on /login (and /login?demo=1) backed by POST /api/auth/demo (toggleable via ENABLE_DEMO_MODE), issuing isolated 24-hour sandbox sessions with automatic cleanup of expired demo accounts',
      'Added a compact Demo Mode banner with Reset Demo Data and Exit Demo / Sign In controls plus a Demo sidebar badge, while enforcing strict isolation, 403 admin blocks, and disabled Google Drive/outbound test webhook side effects in Demo Mode',
    ],
  },
  {
    version: '1.8.0',
    date: '2026-12-02',
    title: 'Hello, Peeko — New Name & Peeking Eye-Coin',
    summary:
      'The app is now Peeko: a friendly way to peek at what is left to spend. Same private ledger, same features, with a refreshed wordmark, a peeking Eye-Coin mascot, and updated icons and copy. Existing data, sign-in sessions, and older backups keep working.',
    highlights: [
      'Renamed the app to Peeko across the sidebar, mobile drawer, sign-in page, Settings, support email, PWA manifest, exports, and notifications, with a new Fredoka wordmark that accents the "ee"',
      'Refreshed the Eye-Coin mascot with a catchlight and a half-lidded peek-a-boo blink on hover (disabled when reduced motion is preferred) and regenerated the favicon, app icons, and Apple touch icon',
      'New exports are named peeko-backup-*; older nabungyuk-backup-* and finsight-backup-* files still import, and sessions, database, and stored settings are untouched',
    ],
  },
  {
    version: '1.7.3',
    date: '2026-12-02',
    title: 'Bug Fixes: Restore Plus Jakarta Sans & Fredoka Font Fallbacks in Standalone Builds',
    summary:
      'Fixes a CSS custom property fallback bug where standalone/Docker builds could lose Plus Jakarta Sans and Fredoka typography and drop back to system/Arial fonts when SSR and CSS next/font variable class hashes differed.',
    highlights: [
      'Moved Fredoka and Plus Jakarta Sans font-family fallbacks inside var(--font-fredoka, ...) and var(--font-jakarta, ...) in globals.css so --ny-font-display and --ny-font-ui remain valid even if the hashed variable class does not match',
    ],
  },
  {
    version: '1.7.2',
    date: '2026-12-02',
    title: 'Bug Fixes: Partial Loan Paid-Off Progress Bar & Edit Loan Modal',
    summary:
      'Fixes partial loan payments leaving the loan card progress bar stuck at 0% paid off and adds an Edit Loan modal so existing loan principal, balance, rate, and schedule details can be corrected directly.',
    highlights: [
      'Updated GET /api/loans and calculateLoanPaidOffPct to derive paid-off progress from the greater of original principal or (current balance + linked non-income loan payments), ensuring partial (e.g., 50%) payments update both Left to Pay and the progress bar accurately',
      'Added an Edit action and modal to /loans cards to update existing loan name, lender, type, starting principal, amount left to pay, interest rate, minimum monthly payment, and due day via PATCH /api/loans/[id]',
      'Fixed CurrencyInput focus-selection handling so replacing pre-filled formatted amounts (e.g., editing an existing IDR loan or transaction) preserves active text selection instead of appending digits',
    ],
  },
  {
    version: '1.7.1',
    date: '2026-12-02',
    title: 'Bug Fixes: Mobile Modals, IDR Currency Input & Linked Loan Payments',
    summary:
      'Fixes mobile and desktop modal positioning across Edit Transaction, Trash, and Add Loan flows, corrects thousands-separator input parsing for zero-decimal currencies like IDR, and applies FX conversion when expense transactions count toward loans or savings goals.',
    highlights: [
      'Portaled AnimatedModal and mobile navigation drawer into document.body and removed lingering CSS animation transforms so Edit, Trash, and Add Loan modals open cleanly on mobile and desktop viewports',
      'Fixed CurrencyInput parsing for zero-decimal currencies (IDR/JPY) so dots and commas used as thousands separators (e.g., 1.000.000) convert accurately without shrinking entered amounts',
      'Added automatic FX conversion from account currency to workspace base currency when linked expense transactions update loan balances or savings goal progress, kept already-linked paid-off loans editable, and guarded income transactions from mutating loans',
    ],
  },
  {
    version: '1.7.0',
    date: '2026-12-02',
    title: 'NabungYuk Rebrand, Design System & Full UI/UX Polish',
    summary:
      'Presentation-layer rebrand from FinSight to NabungYuk featuring the Eye-Coin brand identity, Fredoka and Plus Jakarta Sans typography, unified light/dark token palette, and accessibility and responsive hardening while preserving full compatibility with existing ledgers and legacy FinSight backups.',
    highlights: [
      'New NabungYuk brand identity with the interactive Eye-Coin emblem (<EyeLogo> / <HeroEye> / <CoachEye>), refreshed PWA icons/manifest, and "Know what\'s left to spend." split sign-in experience',
      'Unified --ny-* light and dark design token system with Fredoka display typography and Plus Jakarta Sans UI copy across all 8 core pages, secondary tabs, drawers, and modals',
      'Redesigned Monthly Overview hero gauge, segmented spending-by-category bar, pill navigation tabs, and hardened Recharts axes/tooltips for large IDR values and negative/flat trends',
      'WCAG AA dark-mode contrast, scoped surface-aware hover states, high-contrast :focus-visible keyboard rings, prefers-reduced-motion support, and >= 40px touch targets',
      'Mobile and tablet (360px–768px) bottom-bar clearance and zero-overflow layouts while retaining full backwards compatibility with legacy finsight-backup-*.json imports',
    ],
  },
  {
    version: '1.6.1',
    date: '2026-12-01',
    title: 'Bug Fixes: Google Drive Connect, Shell Stability & Multi-Currency Transfers',
    summary:
      'Fixes Google Drive OAuth backup setup in Settings, prevents navbar and sidebar position shifts when opening modals or dropdowns, and aligns transfer currency and FX balance updates with the selected From account.',
    highlights: [
      'Google Drive backup connection now normalizes folder URLs, resolves Drive redirect URIs reliably, and surfaces inline OAuth errors without losing form inputs',
      'Fixed navbar and sidebar jumping when opening modals or Radix dropdowns by stabilizing root overflow propagation and reference-counted scroll locking',
      'Transfer transactions now follow the selected From account currency, display cross-currency FX previews, and convert destination account credits accurately',
    ],
  },
  {
    version: '1.6.0',
    date: '2026-12-01',
    title: 'User Feature Requests, Product Insights & AI-Ready Feedback Export',
    summary:
      'Share feature ideas directly inside NabungYuk, track request status updates from the admin team, view demand insights by product area, and export AI-ready Markdown or JSON reports.',
    highlights: [
      'Built-in "Request a Feature" modal with product area, priority, and My Feature Requests status tracker',
      'Admin Product Insights strip showing top requested areas, priority counts, and triage controls',
      'One-click AI-ready Markdown clipboard copy and .md / .json export for bug reports and feature requests',
    ],
  },
  {
    version: '1.5.0',
    date: '2026-12-01',
    title: 'Update Notices, Mobile Polish, Bug Reporting & About Section',
    summary:
      'Stay up to date with release highlights, enjoy smoother mobile layouts across small screens, submit bug reports with optional screenshots, and contact support easily.',
    highlights: [
      'In-app release banner & changelog history tracked per account',
      'Mobile responsiveness and touch-target polish for 360px–412px viewports',
      'Built-in "Report a Bug" form with optional screenshot upload & status tracking',
      'Admin Bug Reports Inbox gated by ADMIN_EMAILS allowlist with optional webhook alerts',
      'About NabungYuk & Support section in Settings with app version and support email',
    ],
  },
  {
    version: '1.4.0',
    date: '2026-11-15',
    title: 'Multi-User PostgreSQL, Receipts Vault, Budget Overrides & Annual Insights',
    summary:
      'Multi-user Google OAuth login with isolated PostgreSQL ledgers, receipt attachments, monthly budget overrides, Year-in-Review analytics, and Trash recovery.',
    highlights: [
      'Google OAuth 2.0 sign-in with isolated multi-tenant PostgreSQL data',
      'Receipts Vault with inline preview and Year-End Tax ZIP export',
      'Per-month category budget overrides and Year-in-Review waterfall analytics',
      'Alerts Center drawer, 30-day Trash safety net, and Google Drive sync options',
    ],
  },
  {
    version: '1.3.0',
    date: '2026-11-01',
    title: 'Statement Reconciliation & Month-End Review',
    summary:
      'Match bank and credit card statements cleanly against ledger entries, verify closing balances, and track month-end completion per account.',
    highlights: [
      'CSV/OFX/QIF statement row matching for transactions, splits, and transfers',
      'Balance difference checks and month-end account checklist',
    ],
  },
];

export const LATEST_RELEASE = RELEASES[0];

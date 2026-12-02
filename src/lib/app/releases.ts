export const APP_VERSION = '1.7.3';
export const DEFAULT_SUPPORT_EMAIL = 'support@nabungyuk.app';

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

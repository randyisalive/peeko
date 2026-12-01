# Task: rebrand and redesign FinSight into NabungYuk (presentation layer only)

You are a senior frontend engineer and design-systems lead. Apply the redesign in `claude_redesign/nabungyuk-redesign-pack` to this existing app.

## 0. Ground rules (read first)
1. Presentation layer only. Do NOT change the data model, API routes, auth/OAuth, AI (9Router) integration, backup/restore/import logic, calculations, or any storage keys / database fields / backup file format identifiers. If a rename of anything user-visible would break stored data, keep the internal identifier and change only the label.
2. Do NOT remove any existing feature, section, field or setting. The redesign references show representative sections only.
3. Start in Planning mode. First inspect the repo and write an Implementation Plan artifact (stack: framework, router, styling system and version, component library, icon library, chart library, theming/dark-mode mechanism, i18n/currency utilities). Wait for no one; proceed after the plan, but list assumptions.
4. Work on a new branch `redesign/nabungyuk`. Commit per phase with clear messages.
5. Prefer the repo's existing patterns and libraries. Do not add heavy dependencies. Fonts via the framework's font loader (e.g. `next/font`).

## 1. The pack (before and after)
- `01-original-screens/`: BEFORE screenshots of all 8 pages (full-page and viewport). Source of truth for features, content and structure.
- `02-redesign-reference/`: AFTER markup for the 8 screens (read `NOTE.md`; it is reference markup, not runnable). Source of truth for look, spacing, copy tone and interaction code.
- `03-tokens/tokens.css`: design tokens (light, plus a PROPOSED dark set).
- `04-animation/`: `animations.css`, React hooks/components (`useTween`, `useBurst`, `EyeLogo`) and `INTERACTIONS.md`.
- `05-brand/`: logo SVGs and `BRAND.md`.

## 2. Brand
- Product name: **NabungYuk** (was FinSight). Replace every user-visible occurrence: page titles, metadata, sign-in screen, sidebar, PWA manifest, README, empty states, email/webhook text, backup file name prefix (importer must keep accepting old FinSight backups).
- Logo: Eye-Coin (see `05-brand/`). Build `<EyeLogo>` from `04-animation/react/EyeLogo.tsx`. Generate favicon, app icons (192/512) and manifest icons from `05-brand/app-icon.svg`.
- Tagline: "Know what's left to spend." (sign-in hero).
- Do not use pig imagery or crescent shapes anywhere (Indonesian market).

## 3. Design system
- Load `03-tokens/tokens.css` and map tokens into the repo's theme. No hard-coded hex values in components.
- Fonts: Fredoka 600 for headings and big numbers; Plus Jakarta Sans 500/700 for UI.
- Ink text on guava buttons (never white on guava). Cards: white, 1px `--ny-line`, radius 22px. Buttons and pills fully rounded. Inputs radius 14px, 1.5px border `--ny-field`.
- Layout: dark ink sidebar 210px (logo tile + "NabungYuk" in Fredoka, nav items radius 14px, active = guava pill with ink text), milk page background, page header = Fredoka h1 30px + muted subtitle + primary action on the right.
- Top bar (not in the mock; keep all existing controls): month stepper pill, search pill with the existing shortcut hint, primary "Add Transaction" guava button, notification bell (badge uses guava), theme toggle. Restyle only.
- Dark mode: the app already supports System/Light/Dark. Implement dark using the `.dark` token set, then visually QA every page and fix contrast. The mock did not design dark mode, so use judgment and keep the same hierarchy.
- Responsive: keep the app's existing responsive behavior (sidebar stacking, scrolling tables). Apply tokens and spacing consistently at narrow widths; do not regress mobile.

## 4. Components to build or restyle
Sidebar and nav item; EyeLogo; PageHeader; Card; StatCard; Pill (neutral, mint, pink); Button (primary, outline); Tabs (pill style, active = ink); SegmentedControl; Stepper; ProgressBar (`.ny-bar`); DataRow/Table rows; Field/Select; Banner; EmptyState; ClickBurst layer.

## 5. Page by page
1. Sign in: split layout. Left guava panel with a large eye whose pupil follows the cursor, headline "Know what's left to spend.", subline. Right: card with logo tile, title "Sign in to NabungYuk", Google button, privacy note. Keep the real OAuth flow; add loading/success states.
2. Overview: hero card in ink with the eye gauge and "Safe to spend today" (use real safe-to-spend values), per-week/month text and "used" progress; "Bills due soon" list with check-circle toggles wired to the existing "mark paid" action; 4 stat cards; spending-by-category as a segmented bar plus legend (keep the existing donut data source; the bar is the new presentation); keep the 6-month income vs expenses chart, wealth-over-time chart, upcoming due dates, AI checkup card, and the upcoming-bill alert (restyled).
3. Spending and Budgets: pill tabs (Transactions, Monthly Budgets, Bills and Subscriptions, Auto-Sort Rules, Statement Review), filter row, transaction table with category pills, row selection with a summary bar, keep import/CSV/AI auto-sort/trash actions, receipts and split display, all tab contents.
4. Loans and Debt: 3 stats, loan cards (tag, rate pill, left to pay, min monthly, progress in mint, record payment), payoff calculator with the extra-payment control (slider or chips) and result cards, keep the chart, month-by-month plan table and IOUs section.
5. Savings and Accounts: emergency backup block, credit card usage, investments (keep all), savings goals with Contribute, accounts and total wealth, currency rates.
6. Forecast and Planning: pill tabs, 3 stats, cash chart with 3/6/12 month switch, forecast table, keep history chart, what-if, subscriptions, tax lists.
7. AI Money Coach: offline banner restyled with the sleeping-eye illustration; when the AI is reachable show the awake eye and results. The mock's tips are SAMPLE copy: never hard-code tips; render the real AI output in the new card style.
8. Settings: restyle every section (currency/theme/goals, AI connection, account, backups, guided setup, auto-backup, data health, webhooks). Add steppers and the live 50/30/20 bar for the goals. Keep all fields and validation.

## 6. Motion and interactions
Implement `04-animation/` (copy `animations.css`, hooks and `EyeLogo` into the codebase) and follow `INTERACTIONS.md`. Requirements: transform/opacity only; count-up only on first mount and when a value changes; no animation storms on data refresh; fully honor `prefers-reduced-motion`; every clickable element is a real `<button>` or `<a>` with a visible `:focus-visible` ring (guava, 2px offset); hit targets at least 40px.

## 7. Currency and locale
Keep the existing currency setting and `Intl` formatting. The mock shows IDR (`Rp 101.400`, id-ID format) as sample data only. Add IDR to the currency list if missing; do not change the default currency. Copy stays English unless the app already has i18n.

## 8. Verification (must do)
- Run lint, typecheck, unit tests and a production build; fix everything you introduced.
- Use the browser tool to screenshot all 8 pages at 1440x900 (light and dark) and at about 390px wide; compare with `01-original-screens/` for completeness (no missing features) and with `02-redesign-reference/` for look. Fix gaps.
- Check reduced-motion, keyboard navigation, contrast (WCAG AA), and no layout shift from animations.
- Confirm old backups still import and settings persist.

## 9. Report
Finish with: summary of changes, changed-files list, any deviations from the references and why, open questions, and what still needs human visual QA (especially dark mode).

## Don'ts
No gradient washes, no emoji as icons, no new tracking, no copying sample numbers or sample AI tips from the mock, no removal of features, no unrelated refactors.

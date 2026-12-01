# Interaction spec (what happens on each click, per page)
Global: every button/tab/chip uses `.ny-press` (hover lift, springy squish on press). Cards enter with `.ny-rise` + `.ny-stagger`. Progress bars use `.ny-bar` (grow on mount, ease on change). Primary actions fire `useBurst()` at the pointer. Sidebar items `.ny-nav`. Logo pupil blinks (`.ny-pupil`).
- Sign in: big eye pupil follows cursor. "Continue with Google": spinner then success button. Visual states only; keep the real OAuth flow.
- Overview: money numbers count up on first mount (`useTween`, 1.1s). Hero eye pupil follows cursor; click = burst. Bill rows: check-circle toggles `data-done`, text strikes through.
- Spending: tabs switch; transaction rows are selectable (pink row, summary bar "N selected / Net total" pops in). AI Auto-Sort: spinner then "All sorted" (wire to the real action state).
- Loans: Record payment = burst + balance tweens down by the minimum payment; bar and total debt update live. Extra-payment chips move the knob; months and savings tween.
- Savings: + Contribute = burst + amount/bar tween; at 100% the pill becomes "Done".
- Forecast: 3/6/12-month switch redraws the line (`.ny-draw`, replay by changing key), bars fade in/out, stats tween.
- AI Coach: sleeping eye (closed curve) opens and scans (`.ny-look`) while a checkup runs; result tips pop in staggered; Apply = burst + "Applied". Tip content in the mock is SAMPLE copy.
- Settings: segmented theme, steppers (-/+ by 5, 1 month), 50/30/20 bar resizes live, total pill turns pink when not 100%. Save = spinner then "Saved". Test connection: spinner, then the failure pill shakes (`.ny-shake`).
Rules: transform/opacity only; no animation on every data refresh (count-up on first mount and on value change only); honor prefers-reduced-motion (in animations.css; hooks also check it).

# Redesign reference (after)
These are the 8 redesigned screens as markup from the design canvas (1200px wide, desktop).
They are REFERENCE, not runnable: they use a template syntax (`{{ holes }}`, `<sc-for>`, `<sc-if>`) and a runtime that is not part of your app.
Read them for: layout, spacing, inline styles, copy, colors, component structure, and the JS behavior in the `<script type="text/x-dc">` block at the bottom of each file.
Ignore: `support.js`, `<x-dc>`, `<helmet>` wrappers. Re-implement in your real stack.
Mapping: SignIn=00 sign-in, Main=01 overview, Spending=02, Loans=03, Savings=04, Forecast=05, Coach=06 AI coach, Settings=07.
The mock uses sample data and IDR formatting (Rp 101.400). Do not copy the numbers.
The mock shows representative sections only (no top bar, investments, IOUs, backups, webhooks, etc.). Do NOT remove those features; restyle them with the same system.

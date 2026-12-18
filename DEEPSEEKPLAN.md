# Rencana Fitur Peeko: Gaji Bulanan Dihitung Sejak Awal Bulan

## 1. Ringkasan Masalah

Gaji bulanan pengguna saat ini dianggap sebagai "income yang belum masuk" karena Peeko hanya menghitung transaksi `income` yang sudah benar-benar tercatat sebagai dasar KPI utama. Sebelum payday, dashboard menampilkan income Rp0 dan Money Left Over negatif, padahal pengguna butuh angka **maksimal pengeluaran bulanan** yang bisa dipakai sejak hari pertama untuk mengatur bills, loan, dan tabungan.

### Akar Masalah di Kode

| Tempat | Yang dipakai | Akibat |
|---|---|---|
| KPI **Monthly Income** (`src/app/page.tsx`) | `cashFlow.monthlyIncome` = transaksi `income` yang sudah tercatat | Sebelum gajian dianggap Rp0 |
| **Money Left Over** & **Savings Rate** | `monthlyIncome - monthlyExpenses` (aktual) | Sebelum gajian terlihat minus |
| **Safe to Spend** | `effectiveMonthlyIncome` | Kadang benar, kadang salah |
| **Monthly Trend** & snapshot net worth (`ledger.ts`) | Income aktual saja | Bulan berjalan terlihat defisit sampai gajian masuk |

Sumber utama ada di `src/lib/finance/dashboard-service.ts`:

```ts
const effectiveMonthlyIncome = monthlyIncome > 0 ? monthlyIncome : recurringMonthlyIncome;
```

Kelemahan:
1. **All-or-nothing:** jika sudah ada income lain sekecil apa pun di bulan berjalan, gaji recurring diabaikan total.
2. **Jadwal gaji bukan pendapatan bulanan:** `recurringTransactions` tipe `income` hanya dianggap pengingat; jika `autoPost` mati dan belum di-log, gaji tidak masuk KPI.
3. **Timing gajian tidak dikenal:** tidak ada konsep payday, pending income, atau cash gap sebelum gajian.
4. **Komitmen tidak transparan:** safe-to-spend memakai `Math.max(aktual, recurring, budget)` untuk bills/loans/savings tanpa pemisahan paid vs unpaid.
5. **Planner belum terhubung:** `calculatePaycheckAllocation` di `rollover.ts` dan skenario di `/analytics` memakai input manual, bukan gaji bulanan terjadwal.

**Intinya:** budgeting seharusnya memakai **uang yang akan masuk bulan ini** sebagai dasar rencana, sambil tetap menampilkan status aktualnya.

---

## 2. Model Perhitungan yang Diinginkan

```
Expected Monthly Income  = gaji + income terjadwal lain bulan ini
Received Income          = income yang sudah benar-benar tercatat
Pending Income           = Expected - Received

Total Komitmen Bulanan   = Fixed Bills + Loan Payments + Savings Targets + Extra Debt + Buffer
Maksimal Pengeluaran     = Expected Income - Total Komitmen
Sisa Aman                = Maksimal Pengeluaran - Pengeluaran discretionary sejauh ini
Sisa Aman Harian         = Sisa Aman / sisa hari
```

Contoh:

```
Gaji bulanan        : Rp10.000.000 (masuk tgl 25)
Bills               : Rp 2.000.000
Loan minimum        : Rp 1.500.000
Savings target      : Rp 1.500.000
Buffer              : Rp   500.000
-------------------------------------
Maks pengeluaran    : Rp 4.500.000 / bulan
Sisa aman harian    : +/- Rp 173.000 / hari (26 hari)
```

Di tanggal 5 (belum gajian), dashboard harus menampilkan:

```
Expected Income : Rp10.000.000
Received        : Rp0 - Pending Rp10.000.000 - Payday 25 Des (20 hari lagi)
Max Spending    : Rp4.500.000 / bulan
```

Bukan "Income Rp0" dan "Money Left Over -Rp2.000.000".

---

## 3. Rencana Fitur Bertahap

### Fase 0 - Fondasi Perhitungan & Perbaikan Konsistensi (Prioritas Utama)

**Fitur:**

1. **Income Recognition Mode** di Settings:
   - `Planned` (default untuk pengguna dengan recurring income): gaji dihitung sejak hari pertama bulan.
   - `Received Only`: hanya uang yang sudah masuk (mode konservatif).
2. **Ringkasan Income terstruktur** di Dashboard:
   - `Expected`, `Received`, `Pending`, `Payday berikutnya`.
   - KPI **Monthly Income** menampilkan Expected + progress Received, bukan Rp0.
   - **Money Left Over** menjadi **Projected Left Over** (berdasarkan expected) dan tetap menampilkan aktual terpisah.
3. **Satu sumber perhitungan income** untuk Safe-to-Spend, DTI, Budget Split, Savings Rate, proyeksi, dan AI Summary.
4. **Perbaikan logika income:**
   - Hitung kemunculan recurring income tepat per bulan (bukan `weekly * 4` atau `biweekly * 2`).
   - Dukung gaji bulanan, mingguan, dua-mingguan, tahunan, dan beberapa sumber income.
   - Jangan double-count jika transaksi gaji sudah diposting: expected tetap total rencana, received menjadi progresnya.
   - Jika actual > expected (bonus/lembur), tampilkan surplus dan beri pilihan: tambah ke safe-to-spend atau alokasikan ke tabungan.
5. **UX Recurring Income:**
   - Label jelas di tab Bills & Recurring: "Gaji Bulanan - Rp10.000.000 - tiap tanggal 25".
   - Tombol **"Catat gaji diterima"** saat payday tiba, plus opsi auto-post.
   - Jika tanggal gajian lewat tapi belum dicatat: status **"Expected income overdue"**, bukan langsung dihapus dari rencana.

**Perubahan teknis utama:**

- Modul baru `src/lib/finance/income-plan.ts` dengan fungsi murni:
  - `expandRecurringIncomeForMonth()`
  - `resolveMonthlyIncome()` -> `{ expected, received, pending, recognized, sources, nextPayday }`
  - `buildMonthlyPlan()`
- Update `dashboard-service.ts`: ganti `effectiveMonthlyIncome` dengan objek income di atas; pakai `recognized` untuk `safeToSpend`, `budgetSplit`, `DTI`, dan `projectedNetSavings`.
- Update `safe-to-spend.ts`, `forecast.ts`, `summary-builder.ts`, dan `src/app/page.tsx`.
- Unit test untuk skenario: sebelum gajian, ada income sampingan kecil, gaji masuk lebih awal, gaji telat, bonus, biweekly, mode received-only.
- Sesuai aturan repo: naikkan patch version di `package.json`, `src/lib/app/releases.ts`, dan assertion di `e2e/phase9.spec.ts`.

**Estimasi:** 1-2 hari.

---

### Fase 1 - Monthly Plan / Max Spending Planner

Fitur inti untuk menjawab: "berapa maksimal pengeluaran per bulan biar bisa nabung dan bayar bills + loan".

1. **Halaman / section "Monthly Plan"** (di Dashboard atau halaman `/plan`):
   - Sumber income bulan ini (gaji, side income, bonus).
   - Daftar komitmen:
     - Fixed bills (from recurring + kategori fixed)
     - Loan minimum payments
     - Savings goals / sinking funds
     - Extra debt payment (opsional)
     - Buffer / dana darurat (opsional)
   - **Max Spending** = sisa setelah semua komitmen.
   - Breakdown: per bulan, per minggu, per hari.
2. **Envelope / Zero-based Allocation:**
   - Alokasikan expected income ke kategori: Kebutuhan, Keinginan, Tabungan, Cicilan, Buffer.
   - Indikator `Unallocated` atau `Deficit` agar semua rupiah punya tujuan.
   - Tombol **Auto-fill dari data yang ada** (recurring bills, loan, goals, kategori).
3. **Status Bills & Loans:**
   - Pisahkan **Paid**, **Due before payday**, **Upcoming**, **Overdue**.
   - Peringatan **cash gap**: "Ada tagihan Rp1,5jt jatuh tempo sebelum gajian tanggal 25, saldo rekening Rp800rb."
   - Hitung total komitmen bulanan secara eksplisit, bukan `Math.max` yang membingungkan.
4. **Simulasi "What If":**
   - Slider: tambah tabungan X, bayar utang ekstra Y, tambah pengeluaran tetap Z.
   - Dampak langsung ke Max Spending, savings rate, DTI, dan tanggal lunas utang.
   - `scenario.ts` dan halaman `/analytics` sudah mendukung; tinggal dihubungkan ke Monthly Plan dan income planned.
5. **Perbandingan realitas:**
   - Bandingkan Max Spending dengan rata-rata discretionary spending 3 bulan terakhir.
   - Tampilkan warning jika rencana tidak realistis.

**Perubahan data:**
- Tambah tabel `monthly_plans`:
  - `userId`, `profileId`, `month`
  - `expectedIncomeOverride` (nullable, untuk gaji berubah/bonus)
  - `bufferMinor`, `extraSavingsMinor`, `extraDebtMinor`
  - `notes`, timestamps
- `category_budget_overrides` sudah ada dan bisa dipakai untuk alokasi per bulan.
- Opsional: `recurring_transactions.profileId` dan flag `isPrimaryIncome`.

**Estimasi:** 3-5 hari.

---

### Fase 1.5 - Cash Loan Affordability Simulator (Pinjaman Tunai)

Fitur di dalam Monthly Plan untuk menghitung apakah pengguna mampu mengambil **pinjaman tunai/kredit tanpa agunan**, di mana:

- Uang pinjaman (pokok) diterima tunai dan **dipakai untuk kebutuhan/pengeluaran** pengguna.
- Cicilan bulanan **selalu dibayar dari gaji bulanan**.
- Pokok pinjaman **bukan income** dan tidak boleh menambah Expected Income.
- Cicilan baru dihitung sebagai komitmen utang bulanan dan mengurangi Max Spending.

**Input:**

1. Jumlah pinjaman yang diambil (principal).
2. Bunga tahunan (%) dan metode bunga:
   - `Effective / annuity` (bunga menurun, umum untuk KTA).
   - `Flat` (bunga tetap per bulan, umum di beberapa produk pinjaman).
3. Tenor (bulan).
4. Biaya admin/origination fee (opsional, dipotong di awal).
5. Tanggal mulai / bulan cicilan pertama.
6. Minimum living buffer atau target Max Spending yang ingin dipertahankan (opsional).
7. Batas DTI maksimum (default 35%, hard warning di 43%).

**Output:**

1. **Net cash received** = principal - admin fee.
2. **Monthly installment** dan total bunga.
3. **Total repayment** = principal + bunga + biaya.
4. **Dampak ke Monthly Plan:**
   - Total komitmen utang sebelum vs sesudah.
   - DTI sebelum vs sesudah.
   - Max Spending sebelum vs sesudah.
   - Sisa aman harian sesudah.
   - Apakah savings goals masih tercapai.
5. **Status kelayakan:** `Affordable`, `Tight`, atau `Not affordable`.
6. **Rekomendasi batas pinjaman:**
   - Maksimal cicilan yang aman = `min(income x maxDti - existingLoanMinimums, maxSpendingBefore - minimumLivingBuffer)`.
   - Konversi balik ke maksimal principal berdasarkan tenor dan bunga.
   - Tabel skenario tenor 6/12/18/24/36 bulan.
7. **Amortization schedule** dan proyeksi tanggal lunas.
8. **Salary allocation view:**
   ```
   Gaji
   - Bills
   - Existing loan minimums
   - New cash loan installment
   - Savings goals
   - Buffer
   = Max Spending
   ```
9. **Peringatan:**
   - Cicilan melebihi kemampuan bayar dari gaji.
   - DTI terlalu tinggi.
   - Max Spending turun di bawah kebutuhan hidup.
   - Tenor terlalu panjang sehingga total bunga besar.
   - Pinjaman tunai tidak boleh dicatat sebagai income.

**Aturan akuntansi:**

- Disbursement pinjaman **tidak** membuat transaksi `income`.
- Saat fitur diterapkan, buat record di tabel `loans` (mis. `loanType='cash'` atau `personal`) dengan `originalPrincipal`, `currentBalance`, `apr`, `minimumPayment`, `termMonths`, `dueDay`, dan `startDate`.
- Pembayaran cicilan dicatat sebagai transaksi expense yang terhubung ke `loanId` (atau kategori `debt`), bukan sebagai pengeluaran discretionary biasa, agar tidak double-count.
- Jika uang pinjaman dipakai belanja, belanja tersebut dicatat sebagai expense terpisah; pokok pinjaman tetap bukan income.

**Rumus utama:**

```
Net cash            = principal - adminFee
Monthly installment = annuity(principal, apr, term) atau flat(principal, rate, term)
Total interest      = (monthly installment x term) - principal
Total repayment     = principal + total interest + adminFee

New DTI             = (existingLoanMinimums + newInstallment) / expectedMonthlyIncome x 100
Max Spending after  = expectedIncome - fixedBills - existingLoanMinimums
                      - newInstallment - savingsTargets - buffer
```

**Rekomendasi teknis:**

- Modul pure function baru: `src/lib/finance/cash-loan.ts`.
- Fungsi:
  - `calculateCashLoanQuote({ principal, apr, termMonths, adminFee, method })`
  - `evaluateCashLoanAffordability({ quote, monthlyPlan })`
  - `calculateMaxAffordableCashLoan({ monthlyPlan, termMonths, apr, method, maxDtiPct, minimumLivingBuffer })`
- Reuse `calculateMonthlyLoanPmt` dari `scenario.ts` atau `calculateAmortizationSchedule` dari `loans.ts` jika cocok.
- UI: card **Cash Loan Simulator** di halaman Monthly Plan, dengan input di kiri dan hasil di kanan; responsif untuk mobile.
- Simulasi tidak wajib disimpan. Tombol **Apply to Plan** menyimpan komitmen ke `monthly_plans`; tombol **Create Loan** membuat record di tabel `loans`.
- Unit test: bunga 0%, admin fee, metode flat vs effective, DTI, existing loans, income tidak cukup, inverse max loan, tenor ekstrem.
- E2E: input pinjaman, lihat status, apply ke plan, pastikan income tidak berubah.

**Estimasi:** 1-2 hari.

---

### Fase 2 - Payday Rhythm, Cash Flow Timing & Otomasi

1. **Payday-aware Dashboard:**
   - Timeline gajian -> tagihan -> loan -> tabungan.
   - "Sisa hari menuju gajian", "saldo cukup sampai gajian?".
   - Proyeksi saldo harian, bukan hanya bulanan.
2. **Budget Cycle Option:**
   - Pilih siklus anggaran: kalender bulan (1-31) atau **payday-to-payday** (mis. tgl 25-24).
3. **Payday Allocation / Checklist:**
   - Saat gaji masuk: checklist otomatis - bayar bills, transfer ke sinking fund, bayar loan, sisihkan tabungan, sisa = uang jajan.
   - Opsi auto-transfer ke savings goal / extra payment.
4. **Rollover & Buffer:**
   - Sisa discretionary bulan ini bisa carry-over ke bulan depan, dipindah ke tabungan, atau di-reset.
   - Buffer bulanan untuk gaji telat/tidak tetap.
5. **Alerts & AI Advisor:**
   - Alert pace pengeluaran: "baru tanggal 10 tapi 60% budget harian sudah terpakai".
   - Alert tagihan jatuh tempo sebelum gajian.
   - Alert gaji belum masuk setelah tanggal payday.
   - Tanya AI: "Aku bisa beli HP Rp5jt bulan ini nggak?" dijawab berdasarkan Max Spending dan goal pengguna.
6. **Irregular income:**
   - Untuk freelance/bonus: pakai rata-rata 3-6 bulan atau baseline konservatif (minimum), plus override per bulan.

**Estimasi:** 1-2 minggu.

---

## 4. Urutan Implementasi

1. `income-plan.ts` + unit test (pure functions) - fondasi.
2. Refactor `dashboard-service.ts` + `safe-to-spend.ts` - sumber income konsisten.
3. Update API `/api/dashboard` dan tipe di frontend.
4. Redesign hero & KPI Dashboard: Expected / Received / Pending / Max Spending.
5. UI recurring income + tombol log gaji.
6. Halaman Monthly Plan + simulasi.
7. Cash Loan Simulator di Monthly Plan.
8. Payday timing, alerts, AI summary.
9. E2E test + release notes + version bump.

---

## 5. Keputusan Produk yang Perlu Dikonfirmasi

1. **Jika tanggal gajian lewat tapi gaji belum masuk:** tetap hitung sebagai expected (dengan warning), atau kurangi dari budget?
   - Rekomendasi: tetap dihitung + warning "gaji belum masuk"; user bisa manual sesuaikan jika gagal masuk.
2. **Siklus budget:** kalender bulan (1-31) atau payday-to-payday?
   - Rekomendasi: default kalender bulan, sediakan opsi payday-to-payday di Fase 2.
3. **Jika gaji masuk lebih besar dari perkiraan:** surplus masuk ke safe-to-spend atau otomatis ke tabungan?
   - Rekomendasi: tampilkan pilihan, default ke tabungan / buffer.
4. **Apakah gaji satu-satunya income atau ada side income/bonus?**
   - Jika ada, desain multi-income wajib; jika satu, minimal recurring income sudah cukup.

---

## 6. Prioritas & Estimasi Kasar

| Tahap | Isi | Nilai untuk Pengguna | Estimasi |
|---|---|---|---|
| **P0** | Income planned, Expected/Received/Pending, Max Spending konsisten | Langsung menyelesaikan masalah utama | 1-2 hari |
| **P1** | Monthly Plan, alokasi envelope, paid/unpaid bills, simulasi what-if | Mengatur gaji untuk bills, loan, tabungan secara sadar | 3-5 hari |
| **P1.5** | Cash Loan Simulator: pinjaman tunai, cicilan dari gaji, batas aman pinjaman | Menghitung kemampuan ambil pinjaman tunai tanpa merusak budget | 1-2 hari |
| **P2** | Payday cycle, cash gap, auto-allocation, rollover, alerts, AI | Otomasi dan ketahanan cash flow | 1-2 minggu |

**Rekomendasi MVP:** kerjakan **P0 + P1 inti** dulu. Dengan itu Peeko bisa menjawab pertanyaan utama: *"Gaji bulan ini RpX, setelah bills + loan + nabung, maksimal pengeluaran saya per bulan/per hari berapa?"* - dan angka itu tetap valid sejak tanggal 1, bukan menunggu gajian masuk.

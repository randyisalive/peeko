import { NextRequest, NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { loans, settings } from '@/db/schema';
import { calculateAmortizationSchedule } from '@/lib/finance/loans';
import { syncCurrentNetWorthSnapshot } from '@/lib/finance/ledger';

const createLoanSchema = z.object({
  name: z.string().min(1).max(120),
  lender: z.string().max(120).optional().default(''),
  loanType: z
    .enum(['mortgage', 'auto', 'personal', 'student', 'credit_card', 'informal', 'other'])
    .default('personal'),
  originalPrincipal: z.number().int().positive(),
  currentBalance: z.number().int().min(0),
  apr: z.number().min(0).max(100),
  minimumPayment: z.number().int().min(0),
  dueDay: z.number().int().min(1).max(31).default(15),
  termMonths: z.number().int().min(1).max(600).default(36),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  profileId: z.number().int().positive().optional(),
});

export async function GET(req: NextRequest) {
  try {
    await ensureDbReady();
    const rawProfile = req.nextUrl.searchParams.get('profileId');
    let rows = await db.select().from(loans).orderBy(desc(loans.apr));

    if (rawProfile !== 'all' && rawProfile !== '0') {
      let filterProfileId: number | null = null;
      if (rawProfile) {
        const parsed = parseInt(rawProfile, 10);
        if (Number.isFinite(parsed) && parsed > 0) filterProfileId = parsed;
      } else {
        const [cfg] = await db.select().from(settings).where(eq(settings.id, 1));
        if (cfg && cfg.activeProfileId > 0) filterProfileId = cfg.activeProfileId;
      }
      if (filterProfileId !== null) {
        rows = rows.filter((l) => l.profileId === filterProfileId);
      }
    }

    const enriched = rows.map((loan) => {
      const amort = calculateAmortizationSchedule({
        currentBalance: loan.currentBalance,
        apr: loan.apr,
        minimumPayment: loan.minimumPayment,
      });
      return {
        ...loan,
        monthsToPayoff: amort.monthsToPayoff,
        totalInterestRemaining: amort.totalInterestRemaining,
        projectedPayoffDate: amort.projectedPayoffDate,
        neverPaysOff: amort.neverPaysOff,
        paidOffPct:
          loan.originalPrincipal > 0
            ? Math.min(
                100,
                Math.max(
                  0,
                  Math.round(((loan.originalPrincipal - loan.currentBalance) / loan.originalPrincipal) * 1000) /
                    10
                )
              )
            : 100,
      };
    });

    return NextResponse.json({ loans: enriched });
  } catch (err) {
    console.error('GET /api/loans error:', err);
    return NextResponse.json({ error: 'Failed to load loans' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureDbReady();
    const json = await req.json();
    const parsed = createLoanSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid loan payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const [cfg] = await db.select().from(settings).where(eq(settings.id, 1));
    const effectiveProfileId =
      d.profileId ?? (cfg?.activeProfileId && cfg.activeProfileId > 0 ? cfg.activeProfileId : 1);
    const nowIso = new Date().toISOString();
    const [created] = await db
      .insert(loans)
      .values({
        name: d.name.trim(),
        lender: d.lender.trim(),
        loanType: d.loanType,
        originalPrincipal: d.originalPrincipal,
        currentBalance: d.currentBalance,
        apr: d.apr,
        minimumPayment: d.minimumPayment,
        dueDay: d.dueDay,
        termMonths: d.termMonths,
        startDate: d.startDate,
        isActive: d.currentBalance > 0,
        profileId: effectiveProfileId,
        createdAt: nowIso,
        updatedAt: nowIso,
      })
      .returning();

    await syncCurrentNetWorthSnapshot();
    return NextResponse.json({ loan: created }, { status: 201 });
  } catch (err) {
    console.error('POST /api/loans error:', err);
    return NextResponse.json({ error: 'Failed to create loan' }, { status: 500 });
  }
}

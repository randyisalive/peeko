import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { settings } from '@/db/schema';
import { CURRENCIES } from '@/lib/finance/currency';
import { normalizeBaseUrl } from '@/lib/ai/nine-router';

function maskApiKey(key: string): string {
  if (!key) return '';
  if (key.length <= 8) return '••••••••';
  return `${key.slice(0, 4)}••••${key.slice(-4)}`;
}

const patchSettingsSchema = z.object({
  currency: z.string().refine((c) => c.toUpperCase() in CURRENCIES, 'Unsupported currency').optional(),
  theme: z.enum(['light', 'dark', 'system']).optional(),
  emergencyFundTargetMonths: z.number().int().min(1).max(36).optional(),
  needsTargetPct: z.number().int().min(0).max(100).optional(),
  wantsTargetPct: z.number().int().min(0).max(100).optional(),
  savingsTargetPct: z.number().int().min(0).max(100).optional(),
  nineRouterBaseUrl: z.string().min(1).max(300).optional(),
  nineRouterApiKey: z.string().max(300).optional(),
  nineRouterModel: z.string().max(200).optional(),
  nineRouterFastModel: z.string().max(200).optional(),
  nineRouterReasoningModel: z.string().max(200).optional(),
  nineRouterVisionModel: z.string().max(200).optional(),
  onboardingCompleted: z.boolean().optional(),
  activeProfileId: z.number().int().min(0).optional(),
});

function formatSettingsResponse(row: typeof settings.$inferSelect) {
  return {
    id: row.id,
    currency: row.currency,
    theme: row.theme,
    emergencyFundTargetMonths: row.emergencyFundTargetMonths,
    needsTargetPct: row.needsTargetPct,
    wantsTargetPct: row.wantsTargetPct,
    savingsTargetPct: row.savingsTargetPct,
    nineRouterBaseUrl: row.nineRouterBaseUrl,
    nineRouterModel: row.nineRouterModel,
    nineRouterFastModel: row.nineRouterFastModel,
    nineRouterReasoningModel: row.nineRouterReasoningModel,
    nineRouterVisionModel: row.nineRouterVisionModel,
    lockEnabled: row.lockEnabled,
    onboardingCompleted: row.onboardingCompleted,
    activeProfileId: row.activeProfileId,
    hasApiKey: row.nineRouterApiKey.length > 0,
    maskedApiKey: maskApiKey(row.nineRouterApiKey),
    updatedAt: row.updatedAt,
  };
}

export async function GET() {
  try {
    await ensureDbReady();
    const [row] = await db.select().from(settings).where(eq(settings.id, 1));
    return NextResponse.json({ settings: formatSettingsResponse(row) });
  } catch (err) {
    console.error('GET /api/settings error:', err);
    return NextResponse.json({ error: 'Failed to load settings' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await ensureDbReady();
    const json = await req.json();
    const parsed = patchSettingsSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid settings payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const updateData: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
    };

    if (d.currency !== undefined) updateData.currency = d.currency.toUpperCase();
    if (d.theme !== undefined) updateData.theme = d.theme;
    if (d.emergencyFundTargetMonths !== undefined) {
      updateData.emergencyFundTargetMonths = d.emergencyFundTargetMonths;
    }
    if (d.needsTargetPct !== undefined) updateData.needsTargetPct = d.needsTargetPct;
    if (d.wantsTargetPct !== undefined) updateData.wantsTargetPct = d.wantsTargetPct;
    if (d.savingsTargetPct !== undefined) updateData.savingsTargetPct = d.savingsTargetPct;
    if (d.nineRouterBaseUrl !== undefined) {
      updateData.nineRouterBaseUrl = normalizeBaseUrl(d.nineRouterBaseUrl);
    }
    if (d.nineRouterApiKey !== undefined && !d.nineRouterApiKey.includes('••••')) {
      updateData.nineRouterApiKey = d.nineRouterApiKey.trim();
    }
    if (d.nineRouterModel !== undefined) updateData.nineRouterModel = d.nineRouterModel.trim();
    if (d.nineRouterFastModel !== undefined) {
      updateData.nineRouterFastModel = d.nineRouterFastModel.trim();
    }
    if (d.nineRouterReasoningModel !== undefined) {
      updateData.nineRouterReasoningModel = d.nineRouterReasoningModel.trim();
    }
    if (d.nineRouterVisionModel !== undefined) {
      updateData.nineRouterVisionModel = d.nineRouterVisionModel.trim();
    }
    if (d.onboardingCompleted !== undefined) {
      updateData.onboardingCompleted = d.onboardingCompleted;
    }
    if (d.activeProfileId !== undefined) {
      updateData.activeProfileId = d.activeProfileId;
    }

    const [updated] = await db
      .update(settings)
      .set(updateData)
      .where(eq(settings.id, 1))
      .returning();

    return NextResponse.json({ settings: formatSettingsResponse(updated) });
  } catch (err) {
    console.error('PATCH /api/settings error:', err);
    return NextResponse.json({ error: 'Failed to update settings' }, { status: 500 });
  }
}

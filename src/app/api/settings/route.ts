import { lockRefundLinks, RefundLinkError, validateRefundLinks } from '@/lib/finance/refund-links';
import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady, provisionNewUser } from '@/db';
import { profiles, settings } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { normalizeBaseUrl } from '@/lib/ai/nine-router';
import { CURRENCIES } from '@/lib/finance/currency';
import { decryptSecret, encryptSecret } from '@/lib/security/crypto';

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
  activeProfileId: z.number().int().min(1).optional(),
  lastSeenVersion: z.string().trim().max(40).optional(),
  dailySpendingEnabled: z.boolean().optional(),
  incomeRecognitionMode: z.enum(['planned', 'received_only']).optional(),
  incomeSurplusBehavior: z.enum(['savings', 'safe_to_spend']).optional(),
});

function formatSettingsResponse(row: typeof settings.$inferSelect) {
  const plainKey = row.nineRouterApiKey ? decryptSecret(row.nineRouterApiKey) : '';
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
    onboardingCompleted: row.onboardingCompleted,
    activeProfileId: row.activeProfileId,
    lastSeenVersion: row.lastSeenVersion ?? '',
    dailySpendingEnabled: row.dailySpendingEnabled,
    incomeRecognitionMode:
      row.incomeRecognitionMode === 'received_only' ? 'received_only' : 'planned',
    incomeSurplusBehavior:
      row.incomeSurplusBehavior === 'safe_to_spend' ? 'safe_to_spend' : 'savings',
    hasApiKey: plainKey.length > 0,
    maskedApiKey: maskApiKey(plainKey),
    updatedAt: row.updatedAt,
  };
}

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    let [row] = await db.select().from(settings).where(eq(settings.userId, user.id));
    if (!row) {
      await provisionNewUser(user.id);
      [row] = await db.select().from(settings).where(eq(settings.userId, user.id));
    }
    return NextResponse.json({ settings: formatSettingsResponse(row) });
  } catch (err) {
    return handleApiError(err, 'GET /api/settings', 'Failed to load settings');
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    await provisionNewUser(user.id);

    const json = await req.json();
    const parsed = patchSettingsSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid settings payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    if (d.activeProfileId !== undefined) {
      const [ownedProfile] = await db
        .select({ id: profiles.id })
        .from(profiles)
        .where(and(eq(profiles.id, d.activeProfileId), eq(profiles.userId, user.id)));
      if (!ownedProfile) {
        return NextResponse.json({ error: 'Workspace profile not found' }, { status: 404 });
      }
    }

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
      const cleaned = d.nineRouterApiKey.trim();
      updateData.nineRouterApiKey = cleaned ? encryptSecret(cleaned) : '';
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
    if (d.lastSeenVersion !== undefined) {
      updateData.lastSeenVersion = d.lastSeenVersion;
    }
    if (d.dailySpendingEnabled !== undefined) {
      updateData.dailySpendingEnabled = d.dailySpendingEnabled;
    }
    if (d.incomeRecognitionMode !== undefined) {
      updateData.incomeRecognitionMode = d.incomeRecognitionMode;
    }
    if (d.incomeSurplusBehavior !== undefined) {
      updateData.incomeSurplusBehavior = d.incomeSurplusBehavior;
    }

    const [updated] = await db.transaction(async (tx) => {
      await lockRefundLinks(tx, user.id);
      const rows = await tx
        .update(settings)
        .set(updateData)
        .where(eq(settings.userId, user.id))
        .returning();
      if (d.currency !== undefined) await validateRefundLinks(tx, user.id);
      return rows;
    });

    return NextResponse.json({ settings: formatSettingsResponse(updated) });
  } catch (err) {
    if (err instanceof RefundLinkError) return NextResponse.json({ error: err.message }, { status: 409 });
    return handleApiError(err, 'PATCH /api/settings', 'Failed to update settings');
  }
}

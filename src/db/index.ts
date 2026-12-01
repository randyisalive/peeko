import { count, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';
import { runVersionedMigrations } from './migrate';

const dbUrl =
  process.env.DATABASE_URL || 'postgresql://finsight:finsight@localhost:5432/finsight';

declare global {
  var __finsightPgPool: Pool | undefined;
  var __finsightPgPoolUrl: string | undefined;
  var __finsightDbReadyPromise: Promise<void> | undefined;
  var __finsightDbReadyUrl: string | undefined;
}

function getOrCreatePool(): Pool {
  if (!globalThis.__finsightPgPool || globalThis.__finsightPgPoolUrl !== dbUrl) {
    globalThis.__finsightPgPool = new Pool({
      connectionString: dbUrl,
      max: Number(process.env.PG_POOL_MAX || 20),
    });
    globalThis.__finsightPgPoolUrl = dbUrl;
    globalThis.__finsightDbReadyPromise = undefined;
  }
  return globalThis.__finsightPgPool;
}

export const pool = getOrCreatePool();
export const db = drizzle(pool, { schema });

export const DEFAULT_CATEGORIES = [
  { name: 'Salary & Income', type: 'income', bucket: 'income', isFixed: true, monthlyBudget: 0, color: '#10b981', icon: 'wallet' },
  { name: 'Freelance & Side Income', type: 'income', bucket: 'income', isFixed: false, monthlyBudget: 0, color: '#34d399', icon: 'briefcase' },
  { name: 'Housing & Rent', type: 'expense', bucket: 'needs', isFixed: true, monthlyBudget: 165000, color: '#0ea5e9', icon: 'home' },
  { name: 'Utilities & Internet', type: 'expense', bucket: 'needs', isFixed: true, monthlyBudget: 24000, color: '#38bdf8', icon: 'zap' },
  { name: 'Groceries', type: 'expense', bucket: 'needs', isFixed: false, monthlyBudget: 55000, color: '#22c55e', icon: 'shopping-cart' },
  { name: 'Transportation', type: 'expense', bucket: 'needs', isFixed: false, monthlyBudget: 22000, color: '#6366f1', icon: 'car' },
  { name: 'Insurance & Healthcare', type: 'expense', bucket: 'needs', isFixed: true, monthlyBudget: 18000, color: '#14b8a6', icon: 'shield' },
  { name: 'Dining & Coffee', type: 'expense', bucket: 'wants', isFixed: false, monthlyBudget: 30000, color: '#f59e0b', icon: 'utensils' },
  { name: 'Entertainment & Subscriptions', type: 'expense', bucket: 'wants', isFixed: true, monthlyBudget: 12000, color: '#a855f7', icon: 'film' },
  { name: 'Shopping & Lifestyle', type: 'expense', bucket: 'wants', isFixed: false, monthlyBudget: 25000, color: '#ec4899', icon: 'shopping-bag' },
  { name: 'Loan Payment', type: 'expense', bucket: 'debt', isFixed: true, monthlyBudget: 76000, color: '#f43f5e', icon: 'landmark' },
  { name: 'Savings & Investments', type: 'expense', bucket: 'savings', isFixed: false, monthlyBudget: 80000, color: '#06b6d4', icon: 'piggy-bank' },
  { name: 'Other', type: 'expense', bucket: 'wants', isFixed: false, monthlyBudget: 15000, color: '#64748b', icon: 'tag' },
] as const;

export const DEFAULT_FX_RATES: Array<{ currency: string; rateToBase: number }> = [
  { currency: 'USD', rateToBase: 1 },
  { currency: 'EUR', rateToBase: 1.08 },
  { currency: 'GBP', rateToBase: 1.27 },
  { currency: 'SGD', rateToBase: 0.74 },
  { currency: 'AUD', rateToBase: 0.65 },
  { currency: 'CAD', rateToBase: 0.72 },
  { currency: 'JPY', rateToBase: 0.0065 },
  { currency: 'IDR', rateToBase: 0.000063 },
];

export async function ensureDbReady(): Promise<void> {
  if (!globalThis.__finsightDbReadyPromise || globalThis.__finsightDbReadyUrl !== dbUrl) {
    globalThis.__finsightDbReadyUrl = dbUrl;
    globalThis.__finsightDbReadyPromise = runVersionedMigrations(pool).then(
      () => undefined,
      (err) => {
        globalThis.__finsightDbReadyPromise = undefined;
        throw err;
      }
    );
  }
  await globalThis.__finsightDbReadyPromise;
}

/**
 * Idempotently provisions default workspace rows (profile, settings, categories, FX rates)
 * for a newly created user inside a single transaction.
 */
export async function provisionNewUser(userId: string): Promise<{ activeProfileId: number }> {
  await ensureDbReady();
  const nowIso = new Date().toISOString();

  return db.transaction(async (tx) => {
    const existingProfiles = await tx
      .select()
      .from(schema.profiles)
      .where(eq(schema.profiles.userId, userId));

    let activeProfileId = existingProfiles[0]?.id;
    if (!activeProfileId) {
      const [createdProfile] = await tx
        .insert(schema.profiles)
        .values({
          userId,
          name: 'Personal',
          color: '#0ea5e9',
          icon: 'user',
          createdAt: nowIso,
        })
        .returning({ id: schema.profiles.id });
      activeProfileId = createdProfile.id;
    }

    const [existingSettings] = await tx
      .select()
      .from(schema.settings)
      .where(eq(schema.settings.userId, userId));

    if (!existingSettings) {
      await tx
        .insert(schema.settings)
        .values({
          userId,
          currency: 'USD',
          theme: 'system',
          emergencyFundTargetMonths: 6,
          needsTargetPct: 50,
          wantsTargetPct: 30,
          savingsTargetPct: 20,
          nineRouterBaseUrl: process.env.NINEROUTER_BASE_URL || 'http://localhost:20128/v1',
          nineRouterApiKey: '',
          nineRouterModel: process.env.NINEROUTER_MODEL || '',
          nineRouterFastModel: '',
          nineRouterReasoningModel: '',
          nineRouterVisionModel: '',
          onboardingCompleted: false,
          activeProfileId,
          updatedAt: nowIso,
        })
        .onConflictDoNothing();
    } else if (existingSettings.activeProfileId) {
      activeProfileId = existingSettings.activeProfileId;
    }

    const [{ total: catCount }] = await tx
      .select({ total: count() })
      .from(schema.categories)
      .where(eq(schema.categories.userId, userId));

    if (Number(catCount) === 0) {
      await tx.insert(schema.categories).values(
        DEFAULT_CATEGORIES.map((c) => ({
          ...c,
          userId,
        }))
      );
    }

    await tx
      .insert(schema.fxRates)
      .values(
        DEFAULT_FX_RATES.map((r) => ({
          userId,
          currency: r.currency,
          rateToBase: r.rateToBase,
          updatedAt: nowIso,
        }))
      )
      .onConflictDoNothing();

    return { activeProfileId };
  });
}

/**
 * Resolves the user's active profileId (provisioning defaults if needed).
 */
export async function getUserActiveProfileId(userId: string): Promise<number> {
  const [cfg] = await db
    .select({ activeProfileId: schema.settings.activeProfileId })
    .from(schema.settings)
    .where(eq(schema.settings.userId, userId));

  if (cfg?.activeProfileId) return cfg.activeProfileId;
  const { activeProfileId } = await provisionNewUser(userId);
  return activeProfileId;
}

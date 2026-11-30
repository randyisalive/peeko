import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { count, eq } from 'drizzle-orm';
import * as schema from './schema';
import { runVersionedMigrations } from './migrate';

const dbUrl = process.env.DATABASE_URL || 'file:./data/finance.db';

if (dbUrl.startsWith('file:')) {
  const filePath = dbUrl.slice('file:'.length);
  if (filePath && filePath !== ':memory:') {
    const resolvedDir = path.dirname(path.resolve(process.cwd(), filePath));
    fs.mkdirSync(resolvedDir, { recursive: true });
  }
}

export const client = createClient({ url: dbUrl });
export const db = drizzle(client, { schema });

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

let readyPromise: Promise<void> | null = null;

async function initSchemaAndDefaults() {
  await runVersionedMigrations(client);

  const nowIso = new Date().toISOString();
  const [{ total: settingsCount }] = await db.select({ total: count() }).from(schema.settings);
  if (settingsCount === 0) {
    await db.insert(schema.settings).values({
      id: 1,
      currency: 'USD',
      theme: 'system',
      emergencyFundTargetMonths: 6,
      needsTargetPct: 50,
      wantsTargetPct: 30,
      savingsTargetPct: 20,
      nineRouterBaseUrl: process.env.NINEROUTER_BASE_URL || 'http://localhost:20128/v1',
      nineRouterApiKey: process.env.NINEROUTER_API_KEY || '',
      nineRouterModel: process.env.NINEROUTER_MODEL || '',
      nineRouterFastModel: '',
      nineRouterReasoningModel: '',
      nineRouterVisionModel: '',
      lockEnabled: false,
      lockHash: '',
      lockSecret: crypto.randomBytes(32).toString('hex'),
      updatedAt: nowIso,
    });
  } else {
    const [row] = await db.select().from(schema.settings).where(eq(schema.settings.id, 1));
    if (row && !row.lockSecret) {
      await db
        .update(schema.settings)
        .set({ lockSecret: crypto.randomBytes(32).toString('hex') })
        .where(eq(schema.settings.id, 1));
    }
  }

  const [{ total: catCount }] = await db.select({ total: count() }).from(schema.categories);
  if (catCount === 0) {
    await db.insert(schema.categories).values([...DEFAULT_CATEGORIES]);
  }

  const [{ total: fxCount }] = await db.select({ total: count() }).from(schema.fxRates);
  if (fxCount === 0) {
    await db.insert(schema.fxRates).values(
      DEFAULT_FX_RATES.map((r) => ({
        currency: r.currency,
        rateToBase: r.rateToBase,
        updatedAt: nowIso,
      }))
    );
  }

  const [{ total: profileCount }] = await db.select({ total: count() }).from(schema.profiles);
  if (profileCount === 0) {
    await db.insert(schema.profiles).values({
      id: 1,
      name: 'Personal',
      color: '#0ea5e9',
      icon: 'user',
      createdAt: nowIso,
    });
  }
}

export async function ensureDbReady(): Promise<void> {
  if (!readyPromise) {
    readyPromise = initSchemaAndDefaults().catch((err) => {
      readyPromise = null;
      throw err;
    });
  }
  await readyPromise;
}

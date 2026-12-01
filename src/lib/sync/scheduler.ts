import { and, eq } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { syncTargets } from '@/db/schema';
import { runSyncToTarget } from './backup-sync';

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

export interface ScheduledSyncResult {
  targetId: number;
  name: string;
  status: 'ok' | 'error';
  message: string;
}

export function isSyncTargetDue(
  target: { schedule: string; lastSyncedAt: string | null },
  nowMs = Date.now()
): boolean {
  if (target.schedule !== 'daily' && target.schedule !== 'weekly') {
    return false;
  }
  if (!target.lastSyncedAt) return true;
  const lastMs = Date.parse(target.lastSyncedAt);
  if (!Number.isFinite(lastMs)) return true;
  const interval = target.schedule === 'weekly' ? WEEK_MS : DAY_MS;
  return nowMs - lastMs >= interval;
}

let runningDueSync = false;

export async function runDueScheduledSyncs(onlyUserId?: string): Promise<{
  checked: number;
  ran: number;
  results: ScheduledSyncResult[];
}> {
  if (runningDueSync) {
    return { checked: 0, ran: 0, results: [] };
  }

  runningDueSync = true;
  try {
    await ensureDbReady();
    const targets = onlyUserId
      ? await db.select().from(syncTargets).where(eq(syncTargets.userId, onlyUserId))
      : await db.select().from(syncTargets);
    const nowMs = Date.now();
    const results: ScheduledSyncResult[] = [];

    for (const target of targets) {
      if (!isSyncTargetDue(target, nowMs)) continue;
      const nowIso = new Date().toISOString();
      try {
        const res = await runSyncToTarget(target);
        await db
          .update(syncTargets)
          .set({ lastSyncedAt: nowIso, lastStatus: 'ok', lastError: '' })
          .where(and(eq(syncTargets.id, target.id), eq(syncTargets.userId, target.userId)));
        results.push({
          targetId: target.id,
          name: target.name,
          status: 'ok',
          message: `Synced ${res.bytes} bytes`,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Scheduled sync failed';
        await db
          .update(syncTargets)
          .set({ lastSyncedAt: nowIso, lastStatus: 'error', lastError: msg })
          .where(and(eq(syncTargets.id, target.id), eq(syncTargets.userId, target.userId)));
        results.push({
          targetId: target.id,
          name: target.name,
          status: 'error',
          message: msg,
        });
      }
    }

    return {
      checked: targets.length,
      ran: results.length,
      results,
    };
  } finally {
    runningDueSync = false;
  }
}

declare global {
  var __finsightSyncSchedulerStarted: boolean | undefined;
}

export function startSyncScheduler(): void {
  if (process.env.NODE_ENV === 'test') return;
  if (globalThis.__finsightSyncSchedulerStarted) return;
  globalThis.__finsightSyncSchedulerStarted = true;

  const initialTimer = setTimeout(() => {
    void runDueScheduledSyncs().catch((err) =>
      console.error('[sync-scheduler] initial run error:', err)
    );
  }, 30_000);
  initialTimer.unref?.();

  const recurringTimer = setInterval(() => {
    void runDueScheduledSyncs().catch((err) =>
      console.error('[sync-scheduler] interval run error:', err)
    );
  }, 15 * 60 * 1000);
  recurringTimer.unref?.();
}

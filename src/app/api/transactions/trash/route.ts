import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { accounts, categories } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';
import {
  listTrashedTransactions,
  purgeTrashedTransactions,
  TRASH_RETENTION_DAYS,
} from '@/lib/finance/trash';

const purgeSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(200).optional(),
  profileId: z.number().int().min(0).optional(),
});

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const profileParam = req.nextUrl.searchParams.get('profileId');
    const profileId = profileParam ? parseInt(profileParam, 10) : undefined;
    const [rows, allCats, allAccs] = await Promise.all([
      listTrashedTransactions(user.id, Number.isFinite(profileId) ? profileId : undefined),
      db.select().from(categories).where(eq(categories.userId, user.id)),
      db.select().from(accounts).where(eq(accounts.userId, user.id)),
    ]);

    const catMap = new Map(allCats.map((c) => [c.id, c.name]));
    const accMap = new Map(allAccs.map((a) => [a.id, a.name]));
    const nowMs = Date.now();

    const items = rows.map((r) => {
      const deletedMs = r.deletedAt ? Date.parse(r.deletedAt) : nowMs;
      const elapsedDays = Math.max(0, Math.floor((nowMs - deletedMs) / 86_400_000));
      return {
        ...r,
        categoryName: r.categoryId ? catMap.get(r.categoryId) ?? 'Uncategorized' : 'Uncategorized',
        accountName: r.accountId ? accMap.get(r.accountId) ?? '—' : '—',
        daysRemaining: Math.max(0, TRASH_RETENTION_DAYS - elapsedDays),
      };
    });

    return NextResponse.json({ transactions: items, retentionDays: TRASH_RETENTION_DAYS });
  } catch (err) {
    return handleApiError(err, 'GET /api/transactions/trash', 'Failed to load Trash');
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const body = await req.json().catch(() => ({}));
    const parsed = purgeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid purge request' }, { status: 400 });
    }

    const result = await purgeTrashedTransactions(user.id, {
      ids: parsed.data.ids,
      profileId: parsed.data.profileId,
    });
    return NextResponse.json({ ok: true, purgedCount: result.purgedCount });
  } catch (err) {
    return handleApiError(
      err,
      'DELETE /api/transactions/trash',
      'Failed to purge trashed transactions'
    );
  }
}

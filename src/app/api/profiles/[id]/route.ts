import { NextRequest, NextResponse } from 'next/server';
import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import {
  accounts,
  ious,
  loans,
  profiles,
  savingsGoals,
  settings,
  transactions,
} from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';

const patchProfileSchema = z.object({
  name: z.string().min(1).max(60).optional(),
  color: z.string().max(20).optional(),
  icon: z.string().max(30).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const { id } = await context.params;
    const profileId = parseInt(id, 10);
    if (!Number.isFinite(profileId)) {
      return NextResponse.json({ error: 'Invalid workspace ID' }, { status: 400 });
    }

    const json = await req.json();
    const parsed = patchProfileSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid workspace update' }, { status: 400 });
    }

    const updateData: Record<string, unknown> = {};
    if (parsed.data.name !== undefined) updateData.name = parsed.data.name.trim();
    if (parsed.data.color !== undefined) updateData.color = parsed.data.color;
    if (parsed.data.icon !== undefined) updateData.icon = parsed.data.icon;

    const [updated] = await db
      .update(profiles)
      .set(updateData)
      .where(and(eq(profiles.id, profileId), eq(profiles.userId, user.id)))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: 'Workspace not found' }, { status: 404 });
    }

    return NextResponse.json({ profile: updated });
  } catch (err) {
    return handleApiError(err, 'PATCH /api/profiles/[id]', 'Failed to update workspace');
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const { id } = await context.params;
    const profileId = parseInt(id, 10);
    if (!Number.isFinite(profileId)) {
      return NextResponse.json({ error: 'Invalid workspace ID' }, { status: 400 });
    }

    const userProfiles = await db
      .select()
      .from(profiles)
      .where(eq(profiles.userId, user.id))
      .orderBy(asc(profiles.id));

    const targetProfile = userProfiles.find((p) => p.id === profileId);
    if (!targetProfile) {
      return NextResponse.json({ error: 'Workspace not found' }, { status: 404 });
    }

    const defaultProfileId = userProfiles[0]?.id;
    if (userProfiles.length <= 1 || defaultProfileId === profileId) {
      return NextResponse.json(
        { error: 'The default Personal workspace cannot be deleted.' },
        { status: 400 }
      );
    }

    await Promise.all([
      db
        .update(accounts)
        .set({ profileId: defaultProfileId })
        .where(and(eq(accounts.profileId, profileId), eq(accounts.userId, user.id))),
      db
        .update(transactions)
        .set({ profileId: defaultProfileId })
        .where(and(eq(transactions.profileId, profileId), eq(transactions.userId, user.id))),
      db
        .update(loans)
        .set({ profileId: defaultProfileId })
        .where(and(eq(loans.profileId, profileId), eq(loans.userId, user.id))),
      db
        .update(savingsGoals)
        .set({ profileId: defaultProfileId })
        .where(and(eq(savingsGoals.profileId, profileId), eq(savingsGoals.userId, user.id))),
      db
        .update(ious)
        .set({ profileId: defaultProfileId })
        .where(and(eq(ious.profileId, profileId), eq(ious.userId, user.id))),
    ]);

    const [cfg] = await db.select().from(settings).where(eq(settings.userId, user.id));
    if (cfg && cfg.activeProfileId === profileId) {
      await db
        .update(settings)
        .set({ activeProfileId: defaultProfileId, updatedAt: new Date().toISOString() })
        .where(eq(settings.userId, user.id));
    }

    await db
      .delete(profiles)
      .where(and(eq(profiles.id, profileId), eq(profiles.userId, user.id)));
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, 'DELETE /api/profiles/[id]', 'Failed to delete workspace');
  }
}

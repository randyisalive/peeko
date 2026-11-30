import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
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
      .where(eq(profiles.id, profileId))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: 'Workspace not found' }, { status: 404 });
    }

    return NextResponse.json({ profile: updated });
  } catch (err) {
    console.error('PATCH /api/profiles/[id] error:', err);
    return NextResponse.json({ error: 'Failed to update workspace' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureDbReady();
    const { id } = await context.params;
    const profileId = parseInt(id, 10);
    if (!Number.isFinite(profileId)) {
      return NextResponse.json({ error: 'Invalid workspace ID' }, { status: 400 });
    }
    if (profileId === 1) {
      return NextResponse.json(
        { error: 'The default Personal workspace cannot be deleted.' },
        { status: 400 }
      );
    }

    // Reassign records back to Personal workspace (id = 1) before deleting
    await Promise.all([
      db.update(accounts).set({ profileId: 1 }).where(eq(accounts.profileId, profileId)),
      db.update(transactions).set({ profileId: 1 }).where(eq(transactions.profileId, profileId)),
      db.update(loans).set({ profileId: 1 }).where(eq(loans.profileId, profileId)),
      db.update(savingsGoals).set({ profileId: 1 }).where(eq(savingsGoals.profileId, profileId)),
      db.update(ious).set({ profileId: 1 }).where(eq(ious.profileId, profileId)),
    ]);

    const [cfg] = await db.select().from(settings).where(eq(settings.id, 1));
    if (cfg && cfg.activeProfileId === profileId) {
      await db
        .update(settings)
        .set({ activeProfileId: 1, updatedAt: new Date().toISOString() })
        .where(eq(settings.id, 1));
    }

    await db.delete(profiles).where(eq(profiles.id, profileId));
    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error('DELETE /api/profiles/[id] error:', err);
    return NextResponse.json({ error: 'Failed to delete workspace' }, { status: 500 });
  }
}

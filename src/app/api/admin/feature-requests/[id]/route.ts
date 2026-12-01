import { eq } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { featureRequests } from '@/db/schema';
import { requireAdmin } from '@/lib/auth/admin';
import { handleApiError } from '@/lib/auth/session';

const patchAdminFeatureSchema = z.object({
  status: z.enum(['submitted', 'under_review', 'planned', 'shipped', 'declined']).optional(),
  adminNotes: z.string().max(4000).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin(req);
    await ensureDbReady();

    const { id } = await context.params;
    const reqId = parseInt(id, 10);
    if (!Number.isFinite(reqId) || reqId <= 0) {
      return NextResponse.json({ error: 'Invalid feature request ID' }, { status: 400 });
    }

    const json = await req.json().catch(() => ({}));
    const parsed = patchAdminFeatureSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid update payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const updateData: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
    };
    if (parsed.data.status !== undefined) updateData.status = parsed.data.status;
    if (parsed.data.adminNotes !== undefined) updateData.adminNotes = parsed.data.adminNotes.trim();

    const [updated] = await db
      .update(featureRequests)
      .set(updateData)
      .where(eq(featureRequests.id, reqId))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: 'Feature request not found' }, { status: 404 });
    }

    return NextResponse.json({ request: updated });
  } catch (err) {
    return handleApiError(
      err,
      'PATCH /api/admin/feature-requests/[id]',
      'Failed to update feature request'
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin(req);
    await ensureDbReady();

    const { id } = await context.params;
    const reqId = parseInt(id, 10);
    if (!Number.isFinite(reqId) || reqId <= 0) {
      return NextResponse.json({ error: 'Invalid feature request ID' }, { status: 400 });
    }

    const [deleted] = await db
      .delete(featureRequests)
      .where(eq(featureRequests.id, reqId))
      .returning({ id: featureRequests.id });

    if (!deleted) {
      return NextResponse.json({ error: 'Feature request not found' }, { status: 404 });
    }

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(
      err,
      'DELETE /api/admin/feature-requests/[id]',
      'Failed to delete feature request'
    );
  }
}

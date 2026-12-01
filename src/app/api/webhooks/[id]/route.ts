import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { webhookTargets } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { encryptSecret } from '@/lib/security/crypto';

const updateWebhookSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  isEnabled: z.boolean().optional(),
  url: z
    .string()
    .trim()
    .refine((u) => {
      try {
        const p = new URL(u);
        return p.protocol === 'http:' || p.protocol === 'https:';
      } catch {
        return false;
      }
    }, 'Must be a valid http:// or https:// URL')
    .optional(),
  token: z.string().max(500).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const { id } = await context.params;
    const webhookId = parseInt(id, 10);
    if (!Number.isFinite(webhookId)) {
      return NextResponse.json({ error: 'Invalid webhook ID' }, { status: 400 });
    }

    const [existing] = await db
      .select()
      .from(webhookTargets)
      .where(and(eq(webhookTargets.id, webhookId), eq(webhookTargets.userId, user.id)));
    if (!existing) {
      return NextResponse.json({ error: 'Webhook target not found' }, { status: 404 });
    }

    const json = await req.json();
    const parsed = updateWebhookSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid webhook update payload' }, { status: 400 });
    }

    let nextToken = existing.token;
    if (parsed.data.token !== undefined) {
      const cleaned = parsed.data.token.trim();
      nextToken = cleaned ? encryptSecret(cleaned) : '';
    }

    const [updated] = await db
      .update(webhookTargets)
      .set({
        name: parsed.data.name ?? existing.name,
        isEnabled: parsed.data.isEnabled ?? existing.isEnabled,
        url: parsed.data.url ?? existing.url,
        token: nextToken,
      })
      .where(and(eq(webhookTargets.id, webhookId), eq(webhookTargets.userId, user.id)))
      .returning();

    return NextResponse.json({
      webhook: {
        id: updated.id,
        name: updated.name,
        provider: updated.provider,
        url: updated.url,
        hasToken: Boolean(updated.token),
        isEnabled: updated.isEnabled,
        lastSentAt: updated.lastSentAt,
        lastStatus: updated.lastStatus,
        lastError: updated.lastError,
        createdAt: updated.createdAt,
      },
    });
  } catch (err) {
    return handleApiError(err, 'PATCH /api/webhooks/[id]', 'Failed to update webhook');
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
    const webhookId = parseInt(id, 10);
    if (!Number.isFinite(webhookId)) {
      return NextResponse.json({ error: 'Invalid webhook ID' }, { status: 400 });
    }

    const deleted = await db
      .delete(webhookTargets)
      .where(and(eq(webhookTargets.id, webhookId), eq(webhookTargets.userId, user.id)))
      .returning({ id: webhookTargets.id });
    if (deleted.length === 0) {
      return NextResponse.json({ error: 'Webhook target not found' }, { status: 404 });
    }
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, 'DELETE /api/webhooks/[id]', 'Failed to delete webhook');
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { webhookTargets } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { encryptSecret } from '@/lib/security/crypto';

function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const createWebhookSchema = z.object({
  name: z.string().trim().min(1).max(80),
  provider: z.enum(['ntfy', 'gotify', 'generic']),
  url: z.string().trim().refine(isValidHttpUrl, 'Must be a valid http:// or https:// URL'),
  token: z.string().max(500).optional().default(''),
  isEnabled: z.boolean().optional().default(false),
});

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const rows = await db
      .select()
      .from(webhookTargets)
      .where(eq(webhookTargets.userId, user.id))
      .orderBy(desc(webhookTargets.id));

    return NextResponse.json({
      webhooks: rows.map((w) => ({
        id: w.id,
        name: w.name,
        provider: w.provider,
        url: w.url,
        hasToken: Boolean(w.token),
        isEnabled: w.isEnabled,
        lastSentAt: w.lastSentAt,
        lastStatus: w.lastStatus,
        lastError: w.lastError,
        createdAt: w.createdAt,
      })),
    });
  } catch (err) {
    return handleApiError(err, 'GET /api/webhooks', 'Failed to load webhook targets');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const json = await req.json();
    const parsed = createWebhookSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid webhook payload' },
        { status: 400 }
      );
    }

    const cleanToken = parsed.data.token.trim();
    const [created] = await db
      .insert(webhookTargets)
      .values({
        userId: user.id,
        name: parsed.data.name,
        provider: parsed.data.provider,
        url: parsed.data.url,
        token: cleanToken ? encryptSecret(cleanToken) : '',
        isEnabled: parsed.data.isEnabled,
        lastStatus: 'never',
        lastError: '',
        createdAt: new Date().toISOString(),
      })
      .returning();

    return NextResponse.json(
      {
        webhook: {
          id: created.id,
          name: created.name,
          provider: created.provider,
          url: created.url,
          hasToken: Boolean(created.token),
          isEnabled: created.isEnabled,
          lastSentAt: created.lastSentAt,
          lastStatus: created.lastStatus,
          lastError: created.lastError,
          createdAt: created.createdAt,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, 'POST /api/webhooks', 'Failed to create webhook target');
  }
}

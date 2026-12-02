import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { webhookTargets } from '@/db/schema';
import { isDemoUser } from '@/lib/auth/demo';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { decryptSecret } from '@/lib/security/crypto';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser(req);
    if (isDemoUser(user)) {
      return NextResponse.json(
        { error: 'Outbound test webhooks are disabled in Demo Mode.' },
        { status: 403 }
      );
    }
    await ensureDbReady();
    const { id } = await context.params;
    const webhookId = parseInt(id, 10);
    if (!Number.isFinite(webhookId)) {
      return NextResponse.json({ error: 'Invalid webhook ID' }, { status: 400 });
    }

    const [target] = await db
      .select()
      .from(webhookTargets)
      .where(and(eq(webhookTargets.id, webhookId), eq(webhookTargets.userId, user.id)));
    if (!target) {
      return NextResponse.json({ error: 'Webhook target not found' }, { status: 404 });
    }

    if (!target.isEnabled) {
      return NextResponse.json(
        { error: 'Enable this webhook target before sending a test notification.' },
        { status: 400 }
      );
    }

    const plainToken = target.token ? decryptSecret(target.token) : '';
    const nowIso = new Date().toISOString();
    const title = 'Peeko — Test Alert';
    const message = 'Your webhook integration is connected and ready.';

    let endpoint = target.url;
    let headers: Record<string, string> = {};
    let body: string;

    if (target.provider === 'ntfy') {
      headers = {
        Title: title,
        Priority: 'default',
        ...(plainToken ? { Authorization: `Bearer ${plainToken}` } : {}),
      };
      body = message;
    } else if (target.provider === 'gotify') {
      if (!endpoint.endsWith('/message')) {
        endpoint = `${endpoint.replace(/\/+$/, '')}/message`;
      }
      headers = {
        'Content-Type': 'application/json',
        ...(plainToken ? { 'X-Gotify-Key': plainToken } : {}),
      };
      body = JSON.stringify({ title, message, priority: 5 });
    } else {
      headers = {
        'Content-Type': 'application/json',
        ...(plainToken ? { Authorization: `Bearer ${plainToken}` } : {}),
      };
      body = JSON.stringify({
        source: 'finsight',
        event: 'test',
        title,
        message,
        timestamp: nowIso,
      });
    }

    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers,
        body,
        signal: AbortSignal.timeout(5000),
      });

      if (!resp.ok) {
        const errText = `HTTP ${resp.status} ${resp.statusText}`.trim();
        await db
          .update(webhookTargets)
          .set({ lastSentAt: nowIso, lastStatus: 'error', lastError: errText })
          .where(and(eq(webhookTargets.id, target.id), eq(webhookTargets.userId, user.id)));
        return NextResponse.json({ ok: false, error: errText }, { status: 502 });
      }

      await db
        .update(webhookTargets)
        .set({ lastSentAt: nowIso, lastStatus: 'ok', lastError: '' })
        .where(and(eq(webhookTargets.id, target.id), eq(webhookTargets.userId, user.id)));

      return NextResponse.json({ ok: true, sentAt: nowIso });
    } catch (fetchErr) {
      const errMsg = fetchErr instanceof Error ? fetchErr.message : 'Network delivery failed';
      await db
        .update(webhookTargets)
        .set({ lastSentAt: nowIso, lastStatus: 'error', lastError: errMsg })
        .where(and(eq(webhookTargets.id, target.id), eq(webhookTargets.userId, user.id)));
      return NextResponse.json({ ok: false, error: errMsg }, { status: 502 });
    }
  } catch (err) {
    return handleApiError(err, 'POST /api/webhooks/[id]/test', 'Failed to test webhook');
  }
}

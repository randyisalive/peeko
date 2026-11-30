import { NextRequest, NextResponse } from 'next/server';
import { asc } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { syncTargets } from '@/db/schema';

const createSyncSchema = z.object({
  name: z.string().min(1).max(100),
  targetType: z.enum(['local_folder', 'webdav', 's3']),
  endpointUrl: z.string().max(300).optional().default(''),
  bucketOrPath: z.string().min(1).max(300),
  username: z.string().max(200).optional().default(''),
  secret: z.string().max(300).optional().default(''),
  encryptBackup: z.boolean().optional().default(true),
  schedule: z.enum(['manual', 'daily', 'weekly']).optional().default('manual'),
});

export async function GET() {
  try {
    await ensureDbReady();
    const rows = await db.select().from(syncTargets).orderBy(asc(syncTargets.id));
    return NextResponse.json({
      targets: rows.map((r) => ({
        ...r,
        hasSecret: r.secret.length > 0,
        secret: r.secret ? '••••••••' : '',
      })),
    });
  } catch (err) {
    console.error('GET /api/sync error:', err);
    return NextResponse.json({ error: 'Failed to load sync targets' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureDbReady();
    const json = await req.json();
    const parsed = createSyncSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid sync target configuration', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const [created] = await db
      .insert(syncTargets)
      .values({
        name: d.name.trim(),
        targetType: d.targetType,
        endpointUrl: d.endpointUrl.trim(),
        bucketOrPath: d.bucketOrPath.trim(),
        username: d.username.trim(),
        secret: d.secret.trim(),
        encryptBackup: d.encryptBackup,
        schedule: d.schedule,
        lastSyncedAt: null,
        lastStatus: 'never',
        lastError: '',
        createdAt: new Date().toISOString(),
      })
      .returning();

    return NextResponse.json({
      target: { ...created, hasSecret: created.secret.length > 0, secret: created.secret ? '••••••••' : '' },
    }, { status: 201 });
  } catch (err) {
    console.error('POST /api/sync error:', err);
    return NextResponse.json({ error: 'Failed to create sync target' }, { status: 500 });
  }
}

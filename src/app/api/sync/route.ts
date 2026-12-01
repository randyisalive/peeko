import { NextRequest, NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { syncTargets } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { encryptSecret } from '@/lib/security/crypto';
import {
  normalizeGoogleDriveFolderId,
  parseGoogleDriveSecret,
  serializeGoogleDriveSecret,
} from '@/lib/sync/google-drive';

const createSyncSchema = z.object({
  name: z.string().min(1).max(100),
  targetType: z.enum(['local_folder', 'webdav', 's3', 'google_drive']),
  endpointUrl: z.string().max(300).optional().default(''),
  bucketOrPath: z.string().max(300).optional().default(''),
  username: z.string().max(200).optional().default(''),
  secret: z.string().max(12000).optional().default(''),
  backupPassphrase: z.string().max(300).optional().default(''),
  encryptBackup: z.boolean().optional().default(true),
  schedule: z.enum(['manual', 'daily', 'weekly']).optional().default('manual'),
});

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const rows = await db
      .select()
      .from(syncTargets)
      .where(eq(syncTargets.userId, user.id))
      .orderBy(asc(syncTargets.id));
    return NextResponse.json({
      targets: rows.map((r) => ({
        ...r,
        hasSecret: r.secret.length > 0,
        secret: r.secret ? '••••••••' : '',
      })),
    });
  } catch (err) {
    return handleApiError(err, 'GET /api/sync', 'Failed to load sync targets');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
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
    if (d.targetType === 'local_folder') {
      return NextResponse.json(
        {
          error:
            'Local folder sync is disabled in multi-user mode. Use Google Drive, S3, or WebDAV.',
        },
        { status: 400 }
      );
    }

    if (d.targetType === 's3' && !d.bucketOrPath.trim()) {
      return NextResponse.json({ error: 'Bucket name is required.' }, { status: 400 });
    }

    let storedSecret = d.secret.trim();
    let storedUsername = d.username.trim();
    let storedEndpointUrl = d.endpointUrl.trim();
    let storedBucketOrPath = d.bucketOrPath.trim();
    if (d.targetType === 'google_drive') {
      storedEndpointUrl = storedEndpointUrl || 'https://www.googleapis.com/drive/v3';
      storedBucketOrPath = normalizeGoogleDriveFolderId(storedBucketOrPath);
      try {
        const creds = parseGoogleDriveSecret(d.secret, d.backupPassphrase);
        storedSecret = serializeGoogleDriveSecret(creds);
        if (creds.mode === 'service_account') {
          storedUsername = creds.clientEmail;
        } else if (creds.accountEmail) {
          storedUsername = creds.accountEmail;
        }
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : 'Invalid Google Drive credentials.' },
          { status: 400 }
        );
      }
      if (d.encryptBackup && d.backupPassphrase.trim().length < 4) {
        return NextResponse.json(
          { error: 'Backup password (min 4 characters) is required when backup lock is enabled.' },
          { status: 400 }
        );
      }
    }

    const [created] = await db
      .insert(syncTargets)
      .values({
        userId: user.id,
        name: d.name.trim(),
        targetType: d.targetType,
        endpointUrl: storedEndpointUrl,
        bucketOrPath: storedBucketOrPath,
        username: storedUsername,
        secret: storedSecret ? encryptSecret(storedSecret) : '',
        encryptBackup: d.encryptBackup,
        schedule: d.schedule,
        lastSyncedAt: null,
        lastStatus: 'never',
        lastError: '',
        createdAt: new Date().toISOString(),
      })
      .returning();

    return NextResponse.json(
      {
        target: {
          ...created,
          hasSecret: created.secret.length > 0,
          secret: created.secret ? '••••••••' : '',
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, 'POST /api/sync', 'Failed to create sync target');
  }
}

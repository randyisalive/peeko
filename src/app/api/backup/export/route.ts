import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { encryptBackupJson } from '@/lib/security/crypto';
import { buildBackupSnapshotObject } from '@/lib/sync/backup-data';

const exportSchema = z.object({
  passphrase: z.string().optional().default(''),
  includeAttachments: z.boolean().optional().default(false),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const json = await req.json().catch(() => ({}));
    const parsed = exportSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid export request' }, { status: 400 });
    }

    const snapshot = await buildBackupSnapshotObject(user.id, {
      includeAttachments: parsed.data.includeAttachments,
    });
    const rawJson = JSON.stringify(snapshot, null, 2);
    const dateTag = new Date().toISOString().slice(0, 10);
    const passphrase = parsed.data.passphrase.trim();

    if (passphrase) {
      if (passphrase.length < 4) {
        return NextResponse.json(
          { error: 'Passphrase must be at least 4 characters.' },
          { status: 400 }
        );
      }
      const envelope = encryptBackupJson(rawJson, passphrase);
      return new NextResponse(JSON.stringify(envelope, null, 2), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="nabungyuk-backup-${dateTag}.enc.json"`,
        },
      });
    }

    return new NextResponse(rawJson, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="nabungyuk-backup-${dateTag}.json"`,
      },
    });
  } catch (err) {
    return handleApiError(err, 'POST /api/backup/export', 'Failed to export backup');
  }
}

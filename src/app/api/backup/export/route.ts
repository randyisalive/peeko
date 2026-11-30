import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { encryptBackupJson } from '@/lib/security/crypto';
import { buildBackupSnapshotObject } from '@/lib/sync/backup-data';

const exportSchema = z.object({
  passphrase: z.string().optional().default(''),
});

export async function POST(req: NextRequest) {
  try {
    const json = await req.json().catch(() => ({}));
    const parsed = exportSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid export request' }, { status: 400 });
    }

    const snapshot = await buildBackupSnapshotObject();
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
          'Content-Disposition': `attachment; filename="finsight-backup-${dateTag}.enc.json"`,
        },
      });
    }

    return new NextResponse(rawJson, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="finsight-backup-${dateTag}.json"`,
      },
    });
  } catch (err) {
    console.error('POST /api/backup/export error:', err);
    return NextResponse.json({ error: 'Failed to export backup' }, { status: 500 });
  }
}

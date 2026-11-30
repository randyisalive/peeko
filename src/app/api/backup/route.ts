import { NextRequest, NextResponse } from 'next/server';
import { decryptBackupJson, encryptBackupJson, type EncryptedBackupEnvelope } from '@/lib/security/crypto';
import {
  backupSnapshotSchema,
  buildBackupSnapshotObject,
  restoreBackupSnapshotObject,
} from '@/lib/sync/backup-data';

export async function GET(req: NextRequest) {
  try {
    const passphrase =
      req.headers.get('x-backup-passphrase') || req.nextUrl.searchParams.get('passphrase') || '';
    const snapshot = await buildBackupSnapshotObject();
    const rawJson = JSON.stringify(snapshot, null, 2);
    const dateTag = new Date().toISOString().slice(0, 10);

    if (passphrase.trim()) {
      const envelope = encryptBackupJson(rawJson, passphrase.trim());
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
    console.error('GET /api/backup error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to export backup' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const headerPassphrase = req.headers.get('x-backup-passphrase') || '';

    let candidateSnapshot: unknown = body;
    let passphrase = headerPassphrase;

    if (body && typeof body === 'object' && 'backup' in body && 'passphrase' in body) {
      candidateSnapshot = body.backup;
      passphrase = String(body.passphrase || '');
    }

    if (
      candidateSnapshot &&
      typeof candidateSnapshot === 'object' &&
      (candidateSnapshot as EncryptedBackupEnvelope).encrypted === true
    ) {
      try {
        const decryptedText = decryptBackupJson(
          candidateSnapshot as EncryptedBackupEnvelope,
          passphrase
        );
        candidateSnapshot = JSON.parse(decryptedText);
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : 'Failed to decrypt backup archive' },
          { status: 400 }
        );
      }
    }

    const parsed = backupSnapshotSchema.safeParse(candidateSnapshot);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid backup file format', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const restored = await restoreBackupSnapshotObject(parsed.data);
    return NextResponse.json({ ok: true, restored });
  } catch (err) {
    console.error('POST /api/backup error:', err);
    return NextResponse.json({ error: 'Failed to restore backup' }, { status: 500 });
  }
}

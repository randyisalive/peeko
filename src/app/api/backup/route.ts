import { RefundLinkError } from '@/lib/finance/refund-links';
import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requireUser } from '@/lib/auth/session';
import {
  decryptBackupJson,
  encryptBackupJson,
  type EncryptedBackupEnvelope,
} from '@/lib/security/crypto';
import {
  backupSnapshotSchema,
  buildBackupSnapshotObject,
  restoreBackupSnapshotObject,
} from '@/lib/sync/backup-data';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const passphrase =
      req.headers.get('x-backup-passphrase') || req.nextUrl.searchParams.get('passphrase') || '';
    const includeAttachments =
      req.nextUrl.searchParams.get('includeAttachments') === '1' ||
      req.nextUrl.searchParams.get('includeAttachments') === 'true';
    const snapshot = await buildBackupSnapshotObject(user.id, { includeAttachments });
    const rawJson = JSON.stringify(snapshot, null, 2);
    const dateTag = new Date().toISOString().slice(0, 10);

    if (passphrase.trim()) {
      const envelope = encryptBackupJson(rawJson, passphrase.trim());
      return new NextResponse(JSON.stringify(envelope, null, 2), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="peeko-backup-${dateTag}.enc.json"`,
        },
      });
    }

    return new NextResponse(rawJson, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="peeko-backup-${dateTag}.json"`,
      },
    });
  } catch (err) {
    return handleApiError(err, 'GET /api/backup', 'Failed to export backup');
  }
}

// Accepts JSON backup payloads regardless of filename, keeping legacy finsight-backup-* and
// nabungyuk-backup-* imports compatible alongside new peeko-backup-* exports.
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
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

    const restored = await restoreBackupSnapshotObject(user.id, parsed.data);
    return NextResponse.json({ ok: true, restored });
  } catch (err) {
    if (err instanceof RefundLinkError) return NextResponse.json({ error: err.message }, { status: 400 });
    return handleApiError(err, 'POST /api/backup', 'Failed to restore backup');
  }
}

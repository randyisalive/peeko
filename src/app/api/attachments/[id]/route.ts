import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { attachments } from '@/db/schema';
import { handleApiError, isUnauthorizedError, requireUser, unauthorizedResponse } from '@/lib/auth/session';
import {
  deleteAttachmentFile,
  readAttachmentFile,
} from '@/lib/sync/attachments-storage';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const { id } = await context.params;
    const attId = parseInt(id, 10);
    if (!Number.isFinite(attId)) {
      return NextResponse.json({ error: 'Invalid attachment ID' }, { status: 400 });
    }

    const [row] = await db
      .select()
      .from(attachments)
      .where(and(eq(attachments.id, attId), eq(attachments.userId, user.id)));
    if (!row) {
      return NextResponse.json({ error: 'Attachment not found' }, { status: 404 });
    }

    const data = await readAttachmentFile(user.id, row.profileId, row.storedName);
    return new NextResponse(new Uint8Array(data), {
      status: 200,
      headers: {
        'Content-Type': row.mimeType,
        'Content-Disposition': `inline; filename="${row.fileName}"`,
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return unauthorizedResponse(err.message);
    }
    console.error('GET /api/attachments/[id] error:', err);
    return NextResponse.json({ error: 'Attachment file unavailable' }, { status: 404 });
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
    const attId = parseInt(id, 10);
    if (!Number.isFinite(attId)) {
      return NextResponse.json({ error: 'Invalid attachment ID' }, { status: 400 });
    }

    const [row] = await db
      .select()
      .from(attachments)
      .where(and(eq(attachments.id, attId), eq(attachments.userId, user.id)));
    if (!row) {
      return NextResponse.json({ error: 'Attachment not found' }, { status: 404 });
    }

    await db
      .delete(attachments)
      .where(and(eq(attachments.id, attId), eq(attachments.userId, user.id)));
    await deleteAttachmentFile(user.id, row.profileId, row.storedName);

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, 'DELETE /api/attachments/[id]', 'Failed to delete attachment');
  }
}

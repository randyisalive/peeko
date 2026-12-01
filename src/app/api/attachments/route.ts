import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { db, ensureDbReady, getUserActiveProfileId } from '@/db';
import { attachments } from '@/db/schema';
import { validateOwnedReferences } from '@/lib/auth/ownership';
import { handleApiError, isUnauthorizedError, requireUser, unauthorizedResponse } from '@/lib/auth/session';
import { saveAttachmentFile } from '@/lib/sync/attachments-storage';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const sp = req.nextUrl.searchParams;
    const profileParam = sp.get('profileId');
    const txParam = sp.get('transactionId');
    const loanParam = sp.get('loanId');

    const conditions = [eq(attachments.userId, user.id)];
    if (profileParam && profileParam !== '0' && profileParam !== 'all') {
      const pid = parseInt(profileParam, 10);
      if (Number.isFinite(pid)) conditions.push(eq(attachments.profileId, pid));
    }
    if (txParam) {
      const tid = parseInt(txParam, 10);
      if (Number.isFinite(tid)) conditions.push(eq(attachments.transactionId, tid));
    }
    if (loanParam) {
      const lid = parseInt(loanParam, 10);
      if (Number.isFinite(lid)) conditions.push(eq(attachments.loanId, lid));
    }

    const rows = await db
      .select()
      .from(attachments)
      .where(and(...conditions))
      .orderBy(desc(attachments.createdAt), desc(attachments.id));

    return NextResponse.json({
      attachments: rows.map((r) => ({
        ...r,
        url: `/api/attachments/${r.id}`,
      })),
    });
  } catch (err) {
    return handleApiError(err, 'GET /api/attachments', 'Failed to load attachments');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const formData = await req.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: 'Please select a receipt or document file.' },
        { status: 400 }
      );
    }

    const rawProfile = formData.get('profileId');
    const parsedProfile = rawProfile ? parseInt(String(rawProfile), 10) : NaN;
    const profileId =
      Number.isFinite(parsedProfile) && parsedProfile > 0
        ? parsedProfile
        : await getUserActiveProfileId(user.id);

    const txIdRaw = formData.get('transactionId');
    const transactionId =
      txIdRaw && Number.isFinite(parseInt(String(txIdRaw), 10))
        ? parseInt(String(txIdRaw), 10)
        : null;

    const loanIdRaw = formData.get('loanId');
    const loanId =
      loanIdRaw && Number.isFinite(parseInt(String(loanIdRaw), 10))
        ? parseInt(String(loanIdRaw), 10)
        : null;

    const refErr = await validateOwnedReferences(user.id, { transactionId, loanId });
    if (refErr) {
      return NextResponse.json({ error: refErr }, { status: 404 });
    }

    const notes = String(formData.get('notes') ?? '').slice(0, 500);
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const saved = await saveAttachmentFile({
      userId: user.id,
      profileId,
      originalName: file.name || 'receipt',
      mimeType: file.type || 'application/octet-stream',
      buffer,
    });

    const [created] = await db
      .insert(attachments)
      .values({
        userId: user.id,
        profileId,
        transactionId,
        loanId,
        fileName: saved.sanitizedFileName,
        storedName: saved.storedName,
        mimeType: file.type,
        sizeBytes: buffer.length,
        notes,
        createdAt: new Date().toISOString(),
      })
      .returning();

    return NextResponse.json(
      {
        attachment: {
          ...created,
          url: `/api/attachments/${created.id}`,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return unauthorizedResponse(err.message);
    }
    const message = err instanceof Error ? err.message : 'Failed to upload attachment';
    const isClientError =
      message.includes('Unsupported attachment') || message.includes('Attachment size');
    return NextResponse.json({ error: message }, { status: isClientError ? 400 : 500 });
  }
}

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export const ALLOWED_ATTACHMENT_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
]);

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'application/pdf': '.pdf',
};

export function getAttachmentsBaseDir(): string {
  const custom = process.env.FINSIGHT_ATTACHMENTS_DIR?.trim();
  return custom
    ? path.resolve(custom)
    : path.resolve(process.cwd(), 'data', 'attachments');
}

export function sanitizeDisplayFileName(fileName: string): string {
  const base = path.basename(fileName || 'receipt').replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 120) || 'receipt';
}

function getUserProfileDir(userId: string, profileId: number): string {
  const safeUser = userId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeUser) {
    throw new Error('Invalid user id');
  }
  const safeProfile = Math.max(1, Math.trunc(profileId) || 1);
  return path.join(getAttachmentsBaseDir(), safeUser, String(safeProfile));
}

export function resolveAttachmentFilePath(
  userId: string,
  profileId: number,
  storedName: string
): string {
  const profileDir = getUserProfileDir(userId, profileId);
  const safeStored = path.basename(storedName);
  const resolved = path.resolve(profileDir, safeStored);
  if (!resolved.startsWith(profileDir + path.sep) && resolved !== profileDir) {
    throw new Error('Invalid attachment path');
  }
  return resolved;
}

export async function saveAttachmentFile(params: {
  userId: string;
  profileId: number;
  originalName: string;
  mimeType: string;
  buffer: Buffer;
  storedName?: string;
}): Promise<{ storedName: string; sanitizedFileName: string; fullPath: string }> {
  if (!ALLOWED_ATTACHMENT_MIMES.has(params.mimeType)) {
    throw new Error('Unsupported attachment type. Use JPG, PNG, WebP, GIF, or PDF.');
  }
  if (params.buffer.length <= 0 || params.buffer.length > MAX_ATTACHMENT_BYTES) {
    throw new Error('Attachment size must be between 1 byte and 10 MB.');
  }

  const profileDir = getUserProfileDir(params.userId, params.profileId);
  await fs.mkdir(profileDir, { recursive: true });

  const ext = MIME_TO_EXT[params.mimeType] ?? '';
  const storedName =
    params.storedName && /^[a-zA-Z0-9._-]+$/.test(params.storedName)
      ? path.basename(params.storedName)
      : `${Date.now()}-${crypto.randomUUID()}${ext}`;

  const fullPath = resolveAttachmentFilePath(params.userId, params.profileId, storedName);
  await fs.writeFile(fullPath, params.buffer);

  return {
    storedName,
    sanitizedFileName: sanitizeDisplayFileName(params.originalName),
    fullPath,
  };
}

export async function readAttachmentFile(
  userId: string,
  profileId: number,
  storedName: string
): Promise<Buffer> {
  const fullPath = resolveAttachmentFilePath(userId, profileId, storedName);
  return fs.readFile(fullPath);
}

export async function deleteAttachmentFile(
  userId: string,
  profileId: number,
  storedName: string
): Promise<void> {
  try {
    const fullPath = resolveAttachmentFilePath(userId, profileId, storedName);
    await fs.unlink(fullPath);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code !== 'ENOENT') throw err;
  }
}

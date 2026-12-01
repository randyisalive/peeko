import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getAttachmentsBaseDir, sanitizeDisplayFileName } from './attachments-storage';

export const ALLOWED_BUG_SCREENSHOT_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

export const MAX_BUG_SCREENSHOT_BYTES = 5 * 1024 * 1024; // 5 MB

const MIME_TO_EXT: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

function getUserBugDir(userId: string): string {
  const safeUser = userId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeUser) {
    throw new Error('Invalid user id');
  }
  return path.join(getAttachmentsBaseDir(), 'bug-reports', safeUser);
}

/**
 * Resolves a stored bug screenshot file path safely within the user's bug-reports directory.
 */
export function resolveBugScreenshotPath(userId: string, storedName: string): string {
  const userDir = getUserBugDir(userId);
  const safeStored = path.basename(storedName);
  const resolved = path.resolve(userDir, safeStored);
  if (!resolved.startsWith(userDir + path.sep) && resolved !== userDir) {
    throw new Error('Invalid screenshot path');
  }
  return resolved;
}

/**
 * Validates and persists a user-submitted bug screenshot image on disk.
 */
export async function saveBugScreenshot(params: {
  userId: string;
  originalName: string;
  mimeType: string;
  buffer: Buffer;
}): Promise<{ storedName: string; sanitizedFileName: string }> {
  if (!ALLOWED_BUG_SCREENSHOT_MIMES.has(params.mimeType)) {
    throw new Error('Screenshot must be a PNG, JPEG, WebP, or GIF image.');
  }
  if (params.buffer.length <= 0 || params.buffer.length > MAX_BUG_SCREENSHOT_BYTES) {
    throw new Error('Screenshot size must be between 1 byte and 5 MB.');
  }

  const userDir = getUserBugDir(params.userId);
  await fs.mkdir(userDir, { recursive: true });

  const ext = MIME_TO_EXT[params.mimeType] ?? '.png';
  const storedName = `${Date.now()}-${crypto.randomUUID()}${ext}`;
  const fullPath = resolveBugScreenshotPath(params.userId, storedName);
  await fs.writeFile(fullPath, params.buffer);

  return {
    storedName,
    sanitizedFileName: sanitizeDisplayFileName(params.originalName || `screenshot${ext}`),
  };
}

export async function readBugScreenshot(userId: string, storedName: string): Promise<Buffer> {
  const fullPath = resolveBugScreenshotPath(userId, storedName);
  return fs.readFile(fullPath);
}

export async function deleteBugScreenshot(userId: string, storedName: string): Promise<void> {
  try {
    const fullPath = resolveBugScreenshotPath(userId, storedName);
    await fs.unlink(fullPath);
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
      throw err;
    }
  }
}

/**
 * Sends a non-blocking alert notification to ADMIN_BUG_WEBHOOK_URL (if configured) when a new bug arrives.
 */
export async function notifyAdminBugWebhook(report: {
  id: number;
  title: string;
  severity: string;
  category: string;
  reporterEmail: string;
  pagePath: string;
  appVersion: string;
}): Promise<void> {
  const webhookUrl = process.env.ADMIN_BUG_WEBHOOK_URL?.trim();
  if (!webhookUrl) return;

  try {
    const body = JSON.stringify({
      event: 'bug_report.created',
      id: report.id,
      title: report.title,
      severity: report.severity,
      category: report.category,
      reporterEmail: report.reporterEmail,
      pagePath: report.pagePath,
      appVersion: report.appVersion,
      message: `[FinSight ${report.severity.toUpperCase()}] #${report.id} ${report.title} (from ${report.reporterEmail})`,
    });

    await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Title': `New Bug Report: ${report.title}`.slice(0, 120),
      },
      body,
      signal: AbortSignal.timeout(5000),
    });
  } catch (err) {
    console.warn('Admin bug webhook notification failed:', err);
  }
}

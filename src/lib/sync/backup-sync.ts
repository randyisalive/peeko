import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { encryptBackupJson } from '@/lib/security/crypto';
import { buildBackupSnapshotObject } from './backup-data';

export interface SyncTargetRecord {
  id: number;
  name: string;
  targetType: string; // 'local_folder' | 'webdav' | 's3'
  endpointUrl: string;
  bucketOrPath: string;
  username: string;
  secret: string;
  encryptBackup: boolean;
}

function sha256Hex(data: string | Buffer): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: string | Buffer, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data).digest();
}

async function uploadS3SigV4(params: {
  endpointUrl: string;
  bucket: string;
  objectKey: string;
  accessKey: string;
  secretKey: string;
  body: string;
}) {
  const url = new URL(`${params.endpointUrl.replace(/\/+$/, '')}/${params.bucket}/${params.objectKey}`);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const region = 'us-east-1';
  const service = 's3';
  const payloadHash = sha256Hex(params.body);

  const canonicalHeaders = `host:${url.host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const canonicalRequest = [
    'PUT',
    url.pathname,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${params.secretKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = hmacSha256(kSigning, stringToSign).toString('hex');

  const authHeader = `AWS4-HMAC-SHA256 Credential=${params.accessKey}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const res = await fetch(url.toString(), {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'x-amz-date': amzDate,
      'x-amz-content-sha256': payloadHash,
      Authorization: authHeader,
    },
    body: params.body,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`S3 upload failed (${res.status}): ${text.slice(0, 160)}`);
  }
}

export async function runSyncToTarget(
  target: SyncTargetRecord,
  passphrase?: string
): Promise<{ location: string; bytes: number }> {
  const snapshot = await buildBackupSnapshotObject();
  const rawJson = JSON.stringify(snapshot, null, 2);

  let outputText = rawJson;
  let ext = 'json';
  if (target.encryptBackup) {
    const keyPhrase = passphrase || target.secret;
    if (!keyPhrase || keyPhrase.length < 4) {
      throw new Error('Encryption passphrase (min 4 chars) is required for encrypted sync.');
    }
    outputText = JSON.stringify(encryptBackupJson(rawJson, keyPhrase), null, 2);
    ext = 'enc.json';
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `finsight-backup-${stamp}.${ext}`;

  if (target.targetType === 'local_folder') {
    const dirPath = path.resolve(target.bucketOrPath || './data/sync');
    await fs.mkdir(dirPath, { recursive: true });
    const fullPath = path.join(dirPath, filename);
    await fs.writeFile(fullPath, outputText, 'utf8');
    return { location: fullPath, bytes: Buffer.byteLength(outputText, 'utf8') };
  }

  if (target.targetType === 'webdav') {
    const base = target.endpointUrl.replace(/\/+$/, '');
    const subPath = target.bucketOrPath.replace(/^\/+|\/+$/g, '');
    const targetUrl = subPath ? `${base}/${subPath}/${filename}` : `${base}/${filename}`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (target.username || target.secret) {
      const auth = Buffer.from(`${target.username}:${target.secret}`).toString('base64');
      headers.Authorization = `Basic ${auth}`;
    }
    const res = await fetch(targetUrl, { method: 'PUT', headers, body: outputText });
    if (!res.ok) {
      throw new Error(`WebDAV upload failed (${res.status})`);
    }
    return { location: targetUrl, bytes: Buffer.byteLength(outputText, 'utf8') };
  }

  if (target.targetType === 's3') {
    await uploadS3SigV4({
      endpointUrl: target.endpointUrl,
      bucket: target.bucketOrPath.replace(/^\/+|\/+$/g, ''),
      objectKey: filename,
      accessKey: target.username,
      secretKey: target.secret,
      body: outputText,
    });
    return {
      location: `${target.endpointUrl}/${target.bucketOrPath}/${filename}`,
      bytes: Buffer.byteLength(outputText, 'utf8'),
    };
  }

  throw new Error(`Unsupported sync target type: ${target.targetType}`);
}

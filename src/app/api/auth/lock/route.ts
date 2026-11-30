import { NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME } from '@/lib/security/crypto';

export async function POST() {
  const res = NextResponse.json({ ok: true, unlocked: false });
  res.cookies.delete(SESSION_COOKIE_NAME);
  return res;
}

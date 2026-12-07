import { count } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { db, ensureDbReady } from '@/db';
import { users } from '@/db/schema';
import { requireAdmin } from '@/lib/auth/admin';
import { handleApiError } from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    await ensureDbReady();

    const [result] = await db.select({ total: count() }).from(users);
    return NextResponse.json({ total: result.total });
  } catch (err) {
    return handleApiError(err, 'GET /api/admin/users', 'Failed to load registered user count');
  }
}

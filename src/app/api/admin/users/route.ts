import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/admin';
import { listRegisteredUsers } from '@/lib/auth/admin-users';
import { handleApiError } from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    return NextResponse.json(await listRegisteredUsers());
  } catch (err) {
    return handleApiError(err, 'GET /api/admin/users', 'Failed to load registered users');
  }
}

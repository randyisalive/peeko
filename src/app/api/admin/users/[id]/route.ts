import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/auth/admin';
import { setRegisteredUserActive } from '@/lib/auth/admin-users';
import { handleApiError } from '@/lib/auth/session';

const statusSchema = z.object({ isActive: z.boolean() });

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin(req);
    const { id } = await context.params;
    const parsed = statusSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'Expected an isActive boolean.' }, { status: 400 });
    }

    const user = await setRegisteredUserActive(admin.id, id, parsed.data.isActive);
    if (!user) return NextResponse.json({ error: 'User not found.' }, { status: 404 });

    return NextResponse.json({ user });
  } catch (err) {
    return handleApiError(err, 'PATCH /api/admin/users/[id]', 'Failed to update user status');
  }
}

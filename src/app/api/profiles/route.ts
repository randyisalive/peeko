import { NextRequest, NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { profiles } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';

const createProfileSchema = z.object({
  name: z.string().min(1).max(60),
  color: z.string().max(20).optional().default('#0ea5e9'),
  icon: z.string().max(30).optional().default('user'),
});

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const rows = await db
      .select()
      .from(profiles)
      .where(eq(profiles.userId, user.id))
      .orderBy(asc(profiles.id));
    return NextResponse.json({ profiles: rows });
  } catch (err) {
    return handleApiError(err, 'GET /api/profiles', 'Failed to load workspaces');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const json = await req.json();
    const parsed = createProfileSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid workspace payload' }, { status: 400 });
    }

    const d = parsed.data;
    const [created] = await db
      .insert(profiles)
      .values({
        userId: user.id,
        name: d.name.trim(),
        color: d.color,
        icon: d.icon,
        createdAt: new Date().toISOString(),
      })
      .returning();

    return NextResponse.json({ profile: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err, 'POST /api/profiles', 'Failed to create workspace');
  }
}

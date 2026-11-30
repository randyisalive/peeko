import { NextRequest, NextResponse } from 'next/server';
import { asc } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { profiles } from '@/db/schema';

const createProfileSchema = z.object({
  name: z.string().min(1).max(60),
  color: z.string().max(20).optional().default('#0ea5e9'),
  icon: z.string().max(30).optional().default('user'),
});

export async function GET() {
  try {
    await ensureDbReady();
    const rows = await db.select().from(profiles).orderBy(asc(profiles.id));
    return NextResponse.json({ profiles: rows });
  } catch (err) {
    console.error('GET /api/profiles error:', err);
    return NextResponse.json({ error: 'Failed to load workspaces' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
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
        name: d.name.trim(),
        color: d.color,
        icon: d.icon,
        createdAt: new Date().toISOString(),
      })
      .returning();

    return NextResponse.json({ profile: created }, { status: 201 });
  } catch (err) {
    console.error('POST /api/profiles error:', err);
    return NextResponse.json({ error: 'Failed to create workspace' }, { status: 500 });
  }
}

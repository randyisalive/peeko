import { and, asc, eq } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { accounts, categories, profiles, savedSpendingFilters } from '@/db/schema';
import { requireUser, handleApiError } from '@/lib/auth/session';
import { missingSpendingFilterReferences, spendingFilterNameSchema, spendingFilterSchema } from '@/lib/finance/spending-filters';

const idSchema = z.coerce.number().int().positive().max(2147483647);
const createSchema = z.object({ name: spendingFilterNameSchema, filters: spendingFilterSchema }).strict();
const renameSchema = z.object({ name: spendingFilterNameSchema }).strict();

async function ownedScope(req: NextRequest) {
  const user = await requireUser(req);
  await ensureDbReady();
  const profile = idSchema.safeParse(req.nextUrl.searchParams.get('profileId'));
  if (!profile.success) return { error: NextResponse.json({ error: 'Choose a profile first.' }, { status: 400 }) } as const;

  const [owned] = await db.select({ id: profiles.id }).from(profiles)
    .where(and(eq(profiles.userId, user.id), eq(profiles.id, profile.data)));
  if (!owned) return { error: NextResponse.json({ error: 'Profile not found' }, { status: 404 }) } as const;

  return {
    userId: user.id,
    profileId: owned.id,
    where: and(eq(savedSpendingFilters.userId, user.id), eq(savedSpendingFilters.profileId, owned.id)),
  } as const;
}

async function references(userId: string, profileId: number) {
  const [categoryRows, accountRows] = await Promise.all([
    db.select({ id: categories.id }).from(categories).where(eq(categories.userId, userId)),
    db.select({ id: accounts.id }).from(accounts).where(and(eq(accounts.userId, userId), eq(accounts.profileId, profileId))),
  ]);
  return [new Set(categoryRows.map(({ id }) => String(id))), new Set(accountRows.map(({ id }) => String(id)))] as const;
}

export async function GET(req: NextRequest) {
  try {
    const scope = await ownedScope(req);
    if (scope.error) return scope.error;
    const [rows, refs] = await Promise.all([
      db.select().from(savedSpendingFilters).where(scope.where).orderBy(asc(savedSpendingFilters.name), asc(savedSpendingFilters.id)),
      references(scope.userId, scope.profileId),
    ]);
    return NextResponse.json({
      presets: rows.map(({ id, name, filters }) => ({ id, name, filters, missing: missingSpendingFilterReferences(filters, ...refs) })),
    });
  } catch (err) {
    return handleApiError(err, 'GET spending filters', 'Failed to load saved filters');
  }
}

export async function POST(req: NextRequest) {
  try {
    const scope = await ownedScope(req);
    if (scope.error) return scope.error;
    const body = createSchema.safeParse(await req.json().catch(() => null));
    if (!body.success) return NextResponse.json({ error: 'Enter a name and valid Spending filters.' }, { status: 400 });
    const refs = await references(scope.userId, scope.profileId);
    if (missingSpendingFilterReferences(body.data.filters, ...refs).length) {
      return NextResponse.json({ error: 'The selected category or account is unavailable in this profile.' }, { status: 409 });
    }
    const [preset] = await db.insert(savedSpendingFilters)
      .values({ userId: scope.userId, profileId: scope.profileId, ...body.data })
      .returning({ id: savedSpendingFilters.id });
    return NextResponse.json({ preset }, { status: 201 });
  } catch (err) {
    return handleApiError(err, 'POST spending filters', 'Failed to save filters');
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const scope = await ownedScope(req);
    if (scope.error) return scope.error;
    const id = idSchema.safeParse(req.nextUrl.searchParams.get('id'));
    const body = renameSchema.safeParse(await req.json().catch(() => null));
    if (!id.success || !body.success) return NextResponse.json({ error: 'Enter a valid saved filter name.' }, { status: 400 });
    const [preset] = await db.update(savedSpendingFilters).set(body.data)
      .where(and(scope.where, eq(savedSpendingFilters.id, id.data))).returning({ id: savedSpendingFilters.id });
    if (!preset) return NextResponse.json({ error: 'Saved filter not found' }, { status: 404 });
    return NextResponse.json({ preset });
  } catch (err) {
    return handleApiError(err, 'PATCH spending filters', 'Failed to rename saved filter');
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const scope = await ownedScope(req);
    if (scope.error) return scope.error;
    const id = idSchema.safeParse(req.nextUrl.searchParams.get('id'));
    if (!id.success) return NextResponse.json({ error: 'Invalid saved filter ID' }, { status: 400 });
    const [preset] = await db.delete(savedSpendingFilters)
      .where(and(scope.where, eq(savedSpendingFilters.id, id.data))).returning({ id: savedSpendingFilters.id });
    if (!preset) return NextResponse.json({ error: 'Saved filter not found' }, { status: 404 });
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, 'DELETE spending filters', 'Failed to delete saved filter');
  }
}

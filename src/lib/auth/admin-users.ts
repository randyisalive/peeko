import { desc, eq, inArray } from 'drizzle-orm';
import { db } from '@/db';
import { sessions, users } from '@/db/schema';
import { isAdminEmail } from './admin';
import { ForbiddenError } from './session';

export async function listRegisteredUsers() {
  const accounts = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      isActive: users.isActive,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(desc(users.createdAt), users.id);

  return { total: accounts.length, users: accounts };
}

export type RegisteredUsersResponse = Awaited<ReturnType<typeof listRegisteredUsers>>;

export async function setRegisteredUserActive(adminId: string, userId: string, isActive: boolean) {
  if (adminId === userId && !isActive) {
    throw new ForbiddenError('You cannot deactivate your own account.');
  }

  return db.transaction(async (tx) => {
    // Lock both accounts in a consistent order so concurrent admins cannot deactivate each other.
    const accounts = await tx
      .select({ id: users.id, email: users.email, isActive: users.isActive })
      .from(users)
      .where(inArray(users.id, [adminId, userId]))
      .orderBy(users.id)
      .for('no key update');

    const admin = accounts.find((account) => account.id === adminId);
    if (!admin?.isActive || !isAdminEmail(admin.email)) {
      throw new ForbiddenError('Admin privileges are required to manage user accounts.');
    }

    const target = accounts.find((account) => account.id === userId);
    if (!target) return null;

    if (target.isActive !== isActive) {
      await tx.update(users).set({ isActive, updatedAt: new Date().toISOString() }).where(eq(users.id, userId));
      if (!isActive) await tx.delete(sessions).where(eq(sessions.userId, userId));
    }

    return { id: userId, isActive };
  });
}

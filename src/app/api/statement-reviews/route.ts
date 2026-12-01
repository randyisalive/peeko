import { randomUUID } from 'node:crypto';
import { and, eq, inArray, isNull, or } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { accounts, settings, statementReviews, transactions } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';
import {
  accountPosting,
  isCurrentMatch,
  matchesStatementEntry,
  mergeStatementEntries,
  statementDateSchema,
  statementEntrySchema,
  statementMoneySchema,
  statementMonthSchema,
  summarizeStatement,
  type Posting,
} from '@/lib/finance/statement-review';

const maxRows = 5_000;
const id = z.number().int().positive();
const scope = z.object({ profileId: id, month: statementMonthSchema });
const querySchema = scope.extend({
  profileId: z.coerce.number().int().positive(),
  accountId: z.coerce.number().int().positive().optional(),
});
const requestSchema = z.intersection(
  scope.extend({ accountId: id }),
  z.discriminatedUnion('action', [
    z.object({
      action: z.literal('save'),
      startDate: statementDateSchema,
      endDate: statementDateSchema,
      openingBalance: statementMoneySchema,
      closingBalance: statementMoneySchema,
    }),
    z.object({
      action: z.literal('import'),
      rows: z.array(statementEntrySchema).min(1).max(maxRows),
    }),
    z.object({ action: z.literal('match'), rowKey: z.uuid(), transactionId: id.nullable() }),
    z.object({ action: z.literal('remove'), rowKey: z.uuid() }),
    z.object({ action: z.literal('complete') }),
  ])
);

async function loadWorkspace(
  reader: Pick<typeof db, 'select'>,
  userId: string,
  profileId: number,
  accountId?: number
) {
  const [accountRows, [config]] = await Promise.all([
    reader
      .select()
      .from(accounts)
      .where(
        and(
          eq(accounts.userId, userId),
          eq(accounts.profileId, profileId),
          accountId === undefined ? undefined : eq(accounts.id, accountId)
        )
      ),
    reader
      .select({ currency: settings.currency })
      .from(settings)
      .where(eq(settings.userId, userId)),
  ]);
  const ids = accountRows.map((account) => account.id);
  const [reviews, entries] = ids.length
    ? await Promise.all([
        reader
          .select()
          .from(statementReviews)
          .where(
            and(
              eq(statementReviews.userId, userId),
              inArray(statementReviews.accountId, ids)
            )
          ),
        reader
          .select()
          .from(transactions)
          .where(
            and(
              eq(transactions.userId, userId),
              eq(transactions.profileId, profileId),
              isNull(transactions.deletedAt),
              or(inArray(transactions.accountId, ids), inArray(transactions.toAccountId, ids))
            )
          ),
      ])
    : [[], []];

  const postingsByAccount = new Map(ids.map((accId) => [accId, new Map<number, Posting>()]));
  for (const entry of entries) {
    for (const accId of new Set([entry.accountId, entry.toAccountId])) {
      if (accId === null) continue;
      const posting = accountPosting(entry, accId);
      if (posting) postingsByAccount.get(accId)?.set(posting.id, posting);
    }
  }
  return {
    accounts: accountRows.map((account) => ({
      id: account.id,
      name: account.name,
      currency: (account.currency || config?.currency || 'USD').toUpperCase(),
      creditCard: account.type === 'credit_card',
      postings: postingsByAccount.get(account.id)!,
      reviews: reviews.filter((review) => review.accountId === account.id),
    })),
  };
}

type WorkspaceAccount = Awaited<ReturnType<typeof loadWorkspace>>['accounts'][number];

function describeReview(account: WorkspaceAccount, month: string) {
  const review = account.reviews.find((item) => item.month === month);
  const summary = review
    ? summarizeStatement(review, review.statementRows, account.postings, account.creditCard)
    : null;
  const currencyChanged = Boolean(review && review.currency !== account.currency);
  const status = !summary
    ? 'not_started'
    : currencyChanged || summary.changed > 0 || (review?.completedAt && summary.difference !== 0)
      ? 'needs_review'
      : review?.completedAt && summary.unmatched === 0
        ? 'complete'
        : 'in_progress';
  return { review, summary, currencyChanged, status };
}

const error = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const parsed = querySchema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
    if (!parsed.success) return error('Choose a workspace and month.');
    await ensureDbReady();
    const { profileId, month, accountId } = parsed.data;
    const workspace = await loadWorkspace(db, user.id, profileId);
    const account =
      accountId === undefined
        ? workspace.accounts[0]
        : workspace.accounts.find((item) => item.id === accountId);
    if (accountId !== undefined && !account) {
      return error('Account not found in this workspace.', 404);
    }

    return NextResponse.json({
      checklist: workspace.accounts.map((item) => {
        const { status, summary } = describeReview(item, month);
        return { id: item.id, name: item.name, status, unmatched: summary?.unmatched ?? 0 };
      }),
      selected: account ? buildAccountReview(account, month) : null,
    });
  } catch (cause) {
    return handleApiError(cause, 'GET /api/statement-reviews', 'Could not load statement reviews.');
  }
}

function buildAccountReview(account: WorkspaceAccount, month: string) {
  const { review, summary, currencyChanged } = describeReview(account, month);
  const used = new Set(
    account.reviews.flatMap((item) =>
      item.statementRows.flatMap((row) => (row.match ? [row.match.id] : []))
    )
  );
  const byAmount = new Map<number, Posting[]>();
  for (const posting of account.postings.values()) {
    if (used.has(posting.id)) continue;
    const list = byAmount.get(posting.signedAmount) ?? [];
    list.push(posting);
    byAmount.set(posting.signedAmount, list);
  }
  return {
    id: account.id,
    name: account.name,
    currency: account.currency,
    creditCard: account.creditCard,
    currencyChanged,
    summary,
    review: review
      ? {
          ...review,
          statementRows: review.statementRows.map((row) => {
            const matched = isCurrentMatch(row, account.postings);
            const candidates = row.match
              ? []
              : (byAmount.get(row.signedAmount) ?? [])
                  .filter((candidate) => matchesStatementEntry(row, candidate))
                  .sort(
                    (a, b) =>
                      Math.abs(Date.parse(a.date) - Date.parse(row.date)) -
                        Math.abs(Date.parse(b.date) - Date.parse(row.date)) || a.id - b.id
                  );
            return { ...row, matched, candidates };
          }),
        }
      : null,
  };
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const parsed = requestSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return error('Check the statement details and try again.');
    const data = parsed.data;
    await ensureDbReady();
    return await db.transaction(async (tx) => {
      const {
        accounts: [account],
      } = await loadWorkspace(tx, user.id, data.profileId, data.accountId);
      if (!account) return error('Account not found in this workspace.', 404);
      const { review, summary, currencyChanged } = describeReview(account, data.month);
      const condition = and(
        eq(statementReviews.userId, user.id),
        eq(statementReviews.accountId, data.accountId),
        eq(statementReviews.month, data.month)
      );

      if (currencyChanged) {
        return error(
          'The account currency changed. Restore the original currency to review this statement.',
          409
        );
      }
      if (data.action === 'save') {
        const { startDate, endDate, openingBalance, closingBalance } = data;
        if (startDate > endDate || endDate.slice(0, 7) !== data.month) {
          return error('Enter a valid date range ending in the selected month.');
        }
        if (review?.statementRows.some((row) => row.date < startDate || row.date > endDate)) {
          return error('Remove statement lines outside the new date range before saving.');
        }
        const balances = { startDate, endDate, openingBalance, closingBalance };
        const sameBalances =
          review &&
          Object.entries(balances).every(
            ([key, value]) => review[key as keyof typeof balances] === value
          );
        if (!sameBalances) {
          await tx
            .insert(statementReviews)
            .values({
              userId: user.id,
              ...balances,
              accountId: account.id,
              month: data.month,
              currency: account.currency,
            })
            .onConflictDoUpdate({
              target: [statementReviews.accountId, statementReviews.month],
              set: { ...balances, completedAt: null },
            });
        }
        return NextResponse.json({ ok: true });
      }
      if (!review || !summary) return error('Save the statement dates and balances first.', 409);

      if (data.action === 'complete') {
        if (summary.unmatched > 0 || summary.difference !== 0) {
          return error('Match each statement line and resolve the balance difference first.', 409);
        }
        await tx
          .update(statementReviews)
          .set({ completedAt: new Date().toISOString() })
          .where(condition);
        return NextResponse.json({ ok: true });
      }

      let rows = review.statementRows;
      if (data.action === 'import') {
        if (data.rows.some((row) => row.date < review.startDate || row.date > review.endDate)) {
          return error('The file contains lines outside the statement date range.');
        }
        rows = mergeStatementEntries(rows, data.rows, randomUUID);
        if (rows.length > maxRows) return error('A review can contain up to 5,000 statement lines.');
        if (rows.length === review.statementRows.length) {
          return NextResponse.json({ ok: true, added: 0 });
        }
      } else {
        const row = rows.find((item) => item.key === data.rowKey);
        if (!row) return error('This statement line was removed. Reload the review.', 409);
        if (data.action === 'remove') {
          if (row.match) return error('Undo this match before removing the statement line.', 409);
          rows = rows.filter((item) => item.key !== row.key);
        } else {
          if (data.transactionId === null && !row.match) return NextResponse.json({ ok: true });
          if (data.transactionId !== null && row.match) {
            if (row.match.id === data.transactionId && isCurrentMatch(row, account.postings)) {
              return NextResponse.json({ ok: true });
            }
            return error('Undo the previous match before confirming another.', 409);
          }
          const posting =
            data.transactionId === null ? null : account.postings.get(data.transactionId);
          if (data.transactionId !== null) {
            const alreadyUsed = account.reviews.some((item) =>
              item.statementRows.some(
                (entry) => entry.key !== row.key && entry.match?.id === data.transactionId
              )
            );
            if (!posting || alreadyUsed || !matchesStatementEntry(row, posting)) {
              return error('This transaction is no longer available to match. Reload the review.', 409);
            }
          }
          rows = rows.map((item) =>
            item.key === row.key ? { ...item, match: posting ?? null } : item
          );
        }
      }

      await tx
        .update(statementReviews)
        .set({ statementRows: rows, completedAt: null })
        .where(condition);
      return NextResponse.json({
        ok: true,
        added: Math.max(0, rows.length - review.statementRows.length),
      });
    });
  } catch (cause) {
    return handleApiError(
      cause,
      'POST /api/statement-reviews',
      'Could not save the statement review. Please try again.'
    );
  }
}

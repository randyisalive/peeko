'use client';

import { RefreshCw, ShieldAlert } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFinance } from '@/components/FinanceContext';
import { MotionButton } from '@/components/MotionPrimitives';
import { NyPageHeader, NyPill, NyStatCard } from '@/components/ny/ui';
import type { RegisteredUsersResponse } from '@/lib/auth/admin-users';
import { fetchJson } from '@/lib/query/keys';

const joinedDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const buttonStyle = 'inline-flex min-h-11 items-center justify-center rounded-full border border-ny-field bg-ny-card px-2.5 text-xs font-bold text-ny-text transition-colors hover:border-ny-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ny-text sm:px-4';

type StatusUpdate = Pick<RegisteredUsersResponse['users'][number], 'id' | 'isActive'>;

export default function AdminUsersPage() {
  const { user } = useFinance();
  const queryClient = useQueryClient();
  const queryKey = ['adminRegisteredUsers', user?.id] as const;
  const usersQuery = useQuery({
    queryKey,
    queryFn: () => fetchJson<RegisteredUsersResponse>('/api/admin/users'),
    enabled: Boolean(user?.isAdmin),
  });
  const statusMutation = useMutation({
    mutationFn: ({ id, isActive }: StatusUpdate) => fetchJson<{ user: StatusUpdate }>(
      `/api/admin/users/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive }),
      }
    ),
    onSuccess: async ({ user: updated }) => {
      queryClient.setQueryData<RegisteredUsersResponse>(queryKey, (previous) => previous && {
        ...previous,
        users: previous.users.map((account) => account.id === updated.id
          ? { ...account, isActive: updated.isActive }
          : account),
      });
      await queryClient.invalidateQueries({ queryKey });
    },
  });

  if (!user?.isAdmin) {
    return (
      <div className="mx-auto max-w-xl rounded-[22px] border border-ny-blush bg-ny-card p-6 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[16px] bg-ny-pink-soft text-ny-pink-text">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="mt-3 font-display text-lg font-semibold text-ny-text">
          Admin Access Required
        </h1>
        <p className="mt-1 text-xs text-ny-muted">
          Only accounts listed in the server <code>ADMIN_EMAILS</code> allowlist
          can view registered users.
        </p>
      </div>
    );
  }

  const data = usersQuery.data;
  const activeCount = data?.users.filter((account) => account.isActive).length;
  const inactiveCount = data && activeCount !== undefined ? data.total - activeCount : undefined;
  const countPlaceholder = usersQuery.isLoading ? '…' : '—';

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 sm:space-y-6">
      <NyPageHeader
        title="Registered Users"
        subtitle="Deactivating an account signs the user out and blocks sign-in until you reactivate it."
        actions={
          <MotionButton
            type="button"
            className={`${buttonStyle} px-4 disabled:cursor-wait disabled:opacity-60`}
            onClick={() => void usersQuery.refetch()}
            disabled={usersQuery.isFetching || statusMutation.isPending}
          >
            <RefreshCw
              aria-hidden="true"
              className={`mr-2 size-4 ${usersQuery.isFetching ? 'motion-safe:animate-spin' : ''}`}
            />
            Refresh
          </MotionButton>
        }
      />

      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <NyStatCard label="Total users" value={data?.total ?? countPlaceholder} />
        <NyStatCard label="Active" value={activeCount ?? countPlaceholder} tone="mint" />
        <NyStatCard label="Inactive" value={inactiveCount ?? countPlaceholder} />
      </div>

      {usersQuery.error && (
        <p role="alert" className="rounded-xl bg-ny-pink-soft p-3 text-sm text-ny-pink-text">
          {usersQuery.error.message}
        </p>
      )}
      {statusMutation.error && (
        <p role="alert" className="rounded-xl bg-ny-pink-soft p-3 text-sm text-ny-pink-text">
          {statusMutation.error.message}
        </p>
      )}
      <p role="status" className="sr-only">
        {statusMutation.data && (statusMutation.data.user.isActive ? 'Account activated.' : 'Account deactivated.')}
      </p>

      <div className="overflow-hidden rounded-[22px] border border-ny-line bg-ny-card shadow-(--ny-shadow-card)">
        <table className="w-full table-fixed border-collapse text-left text-ny-text">
          <caption className="sr-only">Registered users</caption>
          <thead className="border-b border-ny-line bg-ny-bg text-xs text-ny-muted">
            <tr>
              <th scope="col" className="py-3 pl-3 sm:pl-5">Account</th>
              <th scope="col" className="hidden w-36 px-2 md:table-cell">Joined</th>
              <th scope="col" className="w-[4.5rem] px-1 sm:w-28 sm:px-2">Status</th>
              <th scope="col" className="w-[6.5rem] pr-3 text-right sm:w-36 sm:pr-5">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ny-line">
            {data?.users.map((account) => {
              const isOwnAccount = account.id === user.id;
              const isSaving = statusMutation.isPending && statusMutation.variables.id === account.id;

              return (
                <tr key={account.id}>
                  <th scope="row" className="py-3 pr-2 pl-3 text-sm font-semibold wrap-anywhere sm:pl-5">
                    {account.name}
                    <div className="mt-0.5 text-xs font-normal text-ny-muted">{account.email}</div>
                  </th>
                  <td className="hidden px-2 text-sm text-ny-muted md:table-cell">
                    <time dateTime={account.createdAt}>{joinedDate.format(new Date(account.createdAt))}</time>
                  </td>
                  <td className="px-1 sm:px-2">
                    <NyPill tone={account.isActive ? 'mint' : 'neutral'}>
                      {account.isActive ? 'Active' : 'Inactive'}
                    </NyPill>
                  </td>
                  <td className="py-2 pr-3 text-right sm:pr-5">
                    {isOwnAccount ? (
                      <span className="text-xs text-ny-muted">Your account</span>
                    ) : (
                      <MotionButton
                        type="button"
                        className={`${buttonStyle} aria-disabled:cursor-wait aria-disabled:opacity-60`}
                        aria-disabled={statusMutation.isPending}
                        onClick={() => {
                          if (!statusMutation.isPending) {
                            statusMutation.mutate({ id: account.id, isActive: !account.isActive });
                          }
                        }}
                      >
                        {isSaving ? 'Saving…' : account.isActive ? 'Deactivate' : 'Activate'}
                        <span className="sr-only"> {account.email}</span>
                      </MotionButton>
                    )}
                  </td>
                </tr>
              );
            })}
            {!data?.users.length && (
              <tr>
                <td colSpan={4} className="px-3 py-8 text-center text-sm text-ny-muted">
                  {usersQuery.isLoading ? 'Loading users…' : usersQuery.isError ? 'Users unavailable' : 'No registered users'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

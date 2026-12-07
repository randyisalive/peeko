"use client";

import React from "react";
import { RefreshCw, ShieldAlert, Users } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useFinance } from "@/components/FinanceContext";
import { NyPageHeader, NyStatCard } from "@/components/ny/ui";
import { MotionButton } from "@/components/MotionPrimitives";
import { fetchJson } from "@/lib/query/keys";

export default function AdminUsersPage() {
  const { user } = useFinance();
  const usersQuery = useQuery({
    queryKey: ["adminRegisteredUsers"],
    queryFn: () => fetchJson<{ total: number }>("/api/admin/users"),
    enabled: Boolean(user?.isAdmin),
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

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <NyPageHeader
        title="Registered Users"
        subtitle="The total number of accounts registered in this app."
        actions={
          <MotionButton
            type="button"
            className="inline-flex min-h-10 items-center rounded-full border-[1.5px] border-ny-field bg-ny-card px-4 py-2 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink"
            onClick={() => void usersQuery.refetch()}
            disabled={usersQuery.isFetching}
          >
            <RefreshCw
              className={`mr-2 h-4 w-4 ${usersQuery.isFetching ? "animate-spin" : ""}`}
            />
            Refresh
          </MotionButton>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <NyStatCard
          label="Total registered users"
          value={usersQuery.isLoading ? "…" : (usersQuery.data?.total ?? "—")}
          sub={
            usersQuery.error instanceof Error
              ? usersQuery.error.message
              : "All accounts in the users table"
          }
          icon={<Users className="h-4 w-4 text-ny-muted" />}
        />
      </div>
    </div>
  );
}

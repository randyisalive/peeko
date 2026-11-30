'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { Lock, Unlock } from 'lucide-react';
import { fetchJson, queryKeys } from '@/lib/query/keys';
import { MotionButton } from './MotionPrimitives';
import { PasswordInput } from './form';

interface AuthStatus {
  lockEnabled: boolean;
  unlocked: boolean;
}

export function LockGate({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { data } = useQuery({
    queryKey: queryKeys.authStatus,
    queryFn: () => fetchJson<AuthStatus>('/api/auth/status'),
    staleTime: 30_000,
  });

  const isLocked = Boolean(data?.lockEnabled && !data?.unlocked);

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    if (!pin.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setError(json.error || 'Incorrect PIN or password.');
        return;
      }
      setPin('');
      await queryClient.invalidateQueries({ queryKey: queryKeys.authStatus });
    } catch {
      setError('Unable to reach local server.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      {children}
      <AnimatePresence>
        {isLocked && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-[100] flex h-dvh items-center justify-center overflow-y-auto bg-slate-950/90 p-4 backdrop-blur-md"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              onSubmit={handleUnlock}
              className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-900 p-6 text-slate-100 shadow-2xl"
            >
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-600/20 text-sky-400">
                <Lock className="h-6 w-6" />
              </div>
              <h2 className="text-center text-lg font-bold">App Locked</h2>
              <p className="mt-1 text-center text-xs text-slate-400">
                Enter your PIN or password to open your finances.
              </p>

              <PasswordInput
                variant="dark"
                autoComplete="current-password"
                autoFocus
                required
                placeholder="Enter PIN or password"
                value={pin}
                onChange={setPin}
                className="mt-4"
              />

              {error && (
                <div className="mt-3 rounded-xl bg-rose-950/70 px-3 py-2 text-center text-xs font-medium text-rose-300">
                  {error}
                </div>
              )}

              <MotionButton
                type="submit"
                disabled={submitting}
                className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-500 disabled:opacity-60"
              >
                <Unlock className="h-4 w-4" />
                {submitting ? 'Unlocking...' : 'Unlock'}
              </MotionButton>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

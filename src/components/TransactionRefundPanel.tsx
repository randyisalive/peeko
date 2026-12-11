'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { formatMoney } from '@/lib/finance/currency';
import { fetchJson } from '@/lib/query/keys';
import { useFinance } from './FinanceContext';
import { NyButton } from './ny/ui';

type RefundDetails = {
  currency: string;
  original?: number;
  refunded?: number;
  netPaid?: number;
  purchase?: { description: string; deletedAt: string | null };
  candidates?: Array<{ id: number; description: string; date: string; amount: number }>;
};

export function TransactionRefundPanel({ transactionId, type }: { transactionId: number; type: 'income' | 'expense' }) {
  const { bumpDataVersion } = useFinance();
  const [purchaseId, setPurchaseId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const url = `/api/transactions/${transactionId}/refund`;
  const { data, error: loadError, isPending } = useQuery({
    queryKey: ['refund-details', transactionId],
    queryFn: () => fetchJson<RefundDetails>(url),
  });

  async function save(id: number | null) {
    setBusy(true);
    setError('');
    try {
      await fetchJson(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ purchaseId: id }),
      });
      setPurchaseId('');
      bumpDataVersion();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update refund link.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Refunds" className="min-w-0 space-y-2 rounded-2xl border border-ny-line bg-ny-bg p-3 text-sm">
      <h3 className="font-bold text-ny-text">{type === 'expense' ? 'Refunds' : 'Purchase refund'}</h3>
      {isPending && <p role="status">Loading refund details…</p>}
      {(error || loadError) && <p role="alert" className="text-ny-pink-text">{error || loadError?.message}</p>}
      {data && type === 'expense' && (
        <dl className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {([
            ['Original amount', data.original],
            ['Refunded amount', data.refunded],
            ['Net paid', data.netPaid],
          ] as const).map(([label, amount]) => (
            <div key={label}>
              <dt className="text-xs text-ny-muted">{label}</dt>
              <dd className="break-words font-bold">{formatMoney(amount ?? 0, data.currency)}</dd>
            </div>
          ))}
        </dl>
      )}
      {data?.purchase && (
        <>
          <p className="break-words">Linked to {data.purchase.description}{data.purchase.deletedAt ? ' (in Trash)' : ''}</p>
          <NyButton type="button" variant="outline" size="sm" disabled={busy} onClick={() => void save(null)}>Unlink refund</NyButton>
        </>
      )}
      {data && type === 'income' && !data.purchase && (
        <>
          <label className="block font-semibold">
            Original purchase
            <select value={purchaseId} onChange={(event) => setPurchaseId(event.target.value)}
              className="mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-ny-field bg-ny-card px-2 text-ny-text">
              <option value="">Choose a purchase</option>
              {data.candidates?.map((item) => (
                <option key={item.id} value={item.id}>{item.date} · {item.description} · {formatMoney(item.amount, data.currency)}</option>
              ))}
            </select>
          </label>
          <NyButton type="button" size="sm" disabled={!purchaseId || busy} onClick={() => void save(Number(purchaseId))}>Link refund</NyButton>
        </>
      )}
    </section>
  );
}

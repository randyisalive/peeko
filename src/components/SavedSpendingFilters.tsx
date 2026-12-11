'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { SpendingFilters } from '@/lib/finance/spending-filters';
import { fetchJson } from '@/lib/query/keys';
import { NyButton } from './ny/ui';

type Preset = {
  id: number;
  name: string;
  filters: SpendingFilters;
  missing: Array<'category' | 'account'>;
};

export function SavedSpendingFilters({
  profileId,
  filters,
  onApply,
}: {
  profileId: number;
  filters: SpendingFilters;
  onApply: (filters: SpendingFilters) => void;
}) {
  const [selectedId, setSelectedId] = useState('');
  const [mode, setMode] = useState<'save' | 'rename' | 'delete' | null>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const url = `/api/spending-filters?profileId=${profileId}`;
  const requestPresets = () => fetchJson<{ presets: Preset[] }>(url);
  const { data, error: loadError, refetch } = useQuery({
    queryKey: ['saved-spending-filters', profileId],
    queryFn: requestPresets,
    enabled: profileId > 0,
  });
  const selected = data?.presets.find((row) => String(row.id) === selectedId);

  function start(next: typeof mode) {
    setMode(next);
    setError('');
    setStatus('');
    setName(next === 'rename' ? selected?.name ?? '' : '');
  }

  async function apply() {
    setBusy(true);
    setError('');
    setStatus('');
    try {
      const fresh = await refetch({ throwOnError: true });
      const preset = fresh.data?.presets.find((row) => String(row.id) === selectedId);
      if (!preset) throw new Error('This saved filter is no longer available.');
      if (preset.missing.length) throw new Error(`Unavailable in this profile: ${preset.missing.join(' and ')}.`);
      onApply(preset.filters);
      setStatus(`Applied ${preset.name}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not apply saved filters.');
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!mode) return;
    setBusy(true);
    setError('');
    try {
      if (mode === 'save') {
        const result = await fetchJson<{ preset: { id: number } }>(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, filters }),
        });
        setSelectedId(String(result.preset.id));
      } else if (selected) {
        await fetchJson(`${url}&id=${selected.id}`, mode === 'delete'
          ? { method: 'DELETE' }
          : { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) });
        if (mode === 'delete') setSelectedId('');
      }
      await refetch({ throwOnError: true });
      setStatus(mode === 'save' ? 'Filters saved.' : mode === 'rename' ? 'Filter renamed.' : 'Filter deleted.');
      setMode(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update saved filters.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Saved spending filters" className="space-y-2 border-t border-ny-line pt-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="block min-w-0 grow basis-40 text-xs font-semibold text-ny-text">
          Saved filters
          <select value={selectedId} disabled={busy || mode !== null} onChange={(event) => {
            setSelectedId(event.target.value);
            setError('');
            setStatus('');
          }} className="mt-1 block min-h-10 w-full min-w-0 rounded-xl border border-ny-field bg-ny-card px-2">
            <option value="">Choose saved filters</option>
            {data?.presets.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
          </select>
        </label>
        <div className="flex flex-wrap gap-1.5">
          <NyButton type="button" size="sm" variant="outline" disabled={!selected || busy || mode !== null || !!selected.missing.length} onClick={() => void apply()}>Apply</NyButton>
          <NyButton type="button" size="sm" variant="outline" disabled={busy || mode !== null} onClick={() => start('save')}>Save current filters</NyButton>
          {selected && (
            <>
              <NyButton type="button" size="sm" variant="outline" disabled={busy || mode !== null} onClick={() => start('rename')}>Rename</NyButton>
              <NyButton type="button" size="sm" variant="outline" disabled={busy || mode !== null} onClick={() => start('delete')}>Delete</NyButton>
            </>
          )}
        </div>
      </div>
      {selected?.missing.length ? (
        <p role="status" className="text-xs text-ny-pink-text">Unavailable in this profile: {selected.missing.join(' and ')}. These filters can’t be applied.</p>
      ) : null}
      {mode && (
        <form onSubmit={(event) => { event.preventDefault(); void submit(); }} className="flex flex-wrap items-end gap-2">
          {mode === 'delete' ? <p className="w-full break-words text-sm">Delete “{selected?.name}”?</p> : (
            <label className="min-w-0 grow basis-40 text-xs font-semibold">
              Filter name
              <input required maxLength={80} value={name} onChange={(event) => setName(event.target.value)}
                className="mt-1 block min-h-10 w-full rounded-xl border border-ny-field bg-ny-card px-2" />
            </label>
          )}
          <NyButton type="submit" size="sm" disabled={busy || (mode !== 'delete' && !name.trim())}>
            {mode === 'delete' ? 'Delete saved filter' : mode === 'rename' ? 'Save name' : 'Save filters'}
          </NyButton>
          <NyButton type="button" size="sm" variant="outline" disabled={busy} onClick={() => start(null)}>Cancel</NyButton>
        </form>
      )}
      {(error || loadError) && <p role="alert" className="text-xs text-ny-pink-text">{error || loadError?.message}</p>}
      {status && <p role="status" className="text-xs text-ny-muted">{status}</p>}
    </section>
  );
}

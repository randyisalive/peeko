'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Eye, FileText, Paperclip, Trash2, Upload } from 'lucide-react';
import { fetchJson, invalidateAllFinanceQueries, queryKeys } from '@/lib/query/keys';
import { useFinance } from './FinanceContext';
import { FileDropzone, FormField } from './form';
import { AnimatedModal, MotionButton } from './MotionPrimitives';

export interface AttachmentItem {
  id: number;
  profileId: number;
  transactionId: number | null;
  loanId: number | null;
  fileName: string;
  storedName: string;
  mimeType: string;
  sizeBytes: number;
  notes: string;
  createdAt: string;
  url: string;
}

interface ReceiptVaultModalProps {
  open: boolean;
  onClose: () => void;
  transactionId?: number | null;
  loanId?: number | null;
  title?: string;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ReceiptVaultModal({
  open,
  onClose,
  transactionId,
  loanId,
  title,
}: ReceiptVaultModalProps) {
  const { activeProfileId, bumpDataVersion } = useFinance();
  const queryClient = useQueryClient();
  const [noteInput, setNoteInput] = useState('');
  const [uploading, setUploading] = useState(false);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<AttachmentItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  const scope = {
    profileId: activeProfileId > 0 ? activeProfileId : undefined,
    transactionId: transactionId ?? undefined,
    loanId: loanId ?? undefined,
  };

  const queryStr = new URLSearchParams();
  if (transactionId) queryStr.set('transactionId', String(transactionId));
  if (loanId) queryStr.set('loanId', String(loanId));
  if (!transactionId && !loanId && activeProfileId > 0) {
    queryStr.set('profileId', String(activeProfileId));
  }

  const { data, isLoading } = useQuery({
    queryKey: queryKeys.attachments(scope),
    queryFn: () =>
      fetchJson<{ attachments: AttachmentItem[] }>(`/api/attachments?${queryStr.toString()}`),
    enabled: open,
  });

  const items = data?.attachments ?? [];

  async function handleFileSelect(file: File) {
    setError(null);
    setSelectedName(file.name);
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('profileId', String(activeProfileId > 0 ? activeProfileId : 1));
      if (transactionId) formData.append('transactionId', String(transactionId));
      if (loanId) formData.append('loanId', String(loanId));
      if (noteInput.trim()) formData.append('notes', noteInput.trim());

      const res = await fetch('/api/attachments', {
        method: 'POST',
        body: formData,
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        attachment?: AttachmentItem;
      };
      if (!res.ok) {
        setError(json.error || 'Failed to upload receipt.');
        return;
      }
      setNoteInput('');
      setSelectedName(null);
      if (json.attachment) setPreviewItem(json.attachment);
      await invalidateAllFinanceQueries(queryClient);
      bumpDataVersion();
    } catch {
      setError('Network error while uploading receipt.');
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(item: AttachmentItem) {
    setError(null);
    const res = await fetch(`/api/attachments/${item.id}`, { method: 'DELETE' });
    if (!res.ok) {
      setError('Failed to remove attachment.');
      return;
    }
    if (previewItem?.id === item.id) setPreviewItem(null);
    await invalidateAllFinanceQueries(queryClient);
    bumpDataVersion();
  }

  return (
    <AnimatedModal open={open} onClose={onClose} maxWidthClass="max-w-2xl">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Paperclip className="h-5 w-5 shrink-0 text-sky-600 dark:text-sky-400" />
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold text-slate-900 dark:text-white">
              {title || 'Receipt & Document Vault'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Stored locally in your private attachments folder (JPG, PNG, WebP, GIF, or PDF up to 10 MB).
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
          <FormField label="Optional Attachment Note">
            <input
              type="text"
              placeholder="e.g., Warranty invoice, itemized receipt"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-base text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-sm"
            />
          </FormField>
          <FormField label="Attach Receipt or Document">
            <FileDropzone
              accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
              onFileSelect={handleFileSelect}
              selectedFileName={selectedName}
              busy={uploading}
              busyLabel="Uploading..."
              label="Tap or drop receipt photo / PDF"
            />
          </FormField>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600 dark:bg-rose-950/50 dark:text-rose-400">
            {error}
          </div>
        )}

        {isLoading ? (
          <div className="h-24 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <Upload className="mx-auto mb-1.5 h-5 w-5 opacity-60" />
            No receipts or documents attached yet.
          </div>
        ) : (
          <div className="space-y-2">
            {items.map((item) => {
              const isPdf = item.mimeType === 'application/pdf';
              const isSelected = previewItem?.id === item.id;
              return (
                <div
                  key={item.id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs ${
                    isSelected
                      ? 'border-sky-400 bg-sky-50/70 dark:border-sky-700 dark:bg-sky-950/40'
                      : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/50'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    {isPdf ? (
                      <FileText className="h-5 w-5 shrink-0 text-rose-500" />
                    ) : (
                      <img
                        src={item.url}
                        alt={item.fileName}
                        className="h-10 w-10 shrink-0 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-900 dark:text-white">
                        {item.fileName}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {formatFileSize(item.sizeBytes)} · {item.createdAt.slice(0, 10)}
                        {item.notes ? ` · ${item.notes}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <MotionButton
                      type="button"
                      onClick={() => setPreviewItem(isSelected ? null : item)}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      {isSelected ? 'Hide' : 'Preview'}
                    </MotionButton>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Open ${item.fileName} in new tab`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <button
                      type="button"
                      aria-label={`Delete ${item.fileName}`}
                      onClick={() => void handleDelete(item)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {previewItem && (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950/5 p-2 dark:border-slate-700 dark:bg-slate-950/60">
            {previewItem.mimeType === 'application/pdf' ? (
              <iframe
                src={previewItem.url}
                title={previewItem.fileName}
                className="h-80 w-full rounded-xl bg-white"
              />
            ) : (
              <img
                src={previewItem.url}
                alt={previewItem.fileName}
                className="mx-auto max-h-80 rounded-xl object-contain"
              />
            )}
          </div>
        )}

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-10 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Done
          </button>
        </div>
      </div>
    </AnimatedModal>
  );
}

'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Eye, FileText, Paperclip, Trash2, Upload, X } from 'lucide-react';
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
      <div className="mb-4 flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-ny-pink-soft text-ny-pink-text">
            <Paperclip className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate font-display text-lg font-semibold text-ny-text">
              {title || 'Receipt & Document Vault'}
            </h2>
            <p className="text-xs text-ny-muted">
              Stored locally in your private attachments folder (JPG, PNG, WebP, GIF, or PDF up to 10 MB).
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Close receipt vault"
          onClick={onClose}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-track hover:text-ny-text"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
          <FormField label="Optional Attachment Note">
            <input
              type="text"
              placeholder="e.g., Warranty invoice, itemized receipt"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              className="h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 text-base text-ny-text outline-none focus:border-ny-guava sm:text-sm"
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
          <div className="rounded-[14px] bg-ny-pink-soft px-3 py-2 text-xs font-semibold text-ny-pink-text">
            {error}
          </div>
        )}

        {isLoading ? (
          <div className="h-24 animate-pulse rounded-[16px] bg-ny-track" />
        ) : items.length === 0 ? (
          <div className="rounded-[22px] border border-dashed border-ny-field p-6 text-center text-xs text-ny-muted">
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
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-[16px] border p-3 text-xs ${
                    isSelected
                      ? 'border-ny-guava bg-ny-pink-soft/50'
                      : 'border-ny-line bg-ny-bg/60'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    {isPdf ? (
                      <FileText className="h-5 w-5 shrink-0 text-ny-pink-text" />
                    ) : (
                      <img
                        src={item.url}
                        alt={item.fileName}
                        className="h-10 w-10 shrink-0 rounded-[10px] border border-ny-line object-cover"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-ny-text">
                        {item.fileName}
                      </div>
                      <div className="text-[11px] text-ny-muted">
                        {formatFileSize(item.sizeBytes)} · {item.createdAt.slice(0, 10)}
                        {item.notes ? ` · ${item.notes}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <MotionButton
                      type="button"
                      onClick={() => setPreviewItem(isSelected ? null : item)}
                      className="inline-flex h-10 items-center gap-1 rounded-full border-[1.5px] border-ny-field bg-ny-card px-3 text-[11px] font-bold text-ny-text transition-colors hover:border-ny-ink"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      {isSelected ? 'Hide' : 'Preview'}
                    </MotionButton>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Open ${item.fileName} in new tab`}
                      className="flex h-10 w-10 items-center justify-center rounded-full border-[1.5px] border-ny-field bg-ny-card text-ny-text transition-colors hover:border-ny-ink"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <button
                      type="button"
                      aria-label={`Delete ${item.fileName}`}
                      onClick={() => void handleDelete(item)}
                      className="flex h-10 w-10 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-pink-soft hover:text-ny-pink-text"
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
          <div className="overflow-hidden rounded-[18px] border border-ny-line bg-ny-bg p-2">
            {previewItem.mimeType === 'application/pdf' ? (
              <iframe
                src={previewItem.url}
                title={previewItem.fileName}
                className="h-80 w-full rounded-[14px] bg-white"
              />
            ) : (
              <img
                src={previewItem.url}
                alt={previewItem.fileName}
                className="mx-auto max-h-80 rounded-[14px] object-contain"
              />
            )}
          </div>
        )}

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-10 rounded-full border-[1.5px] border-ny-field bg-ny-card px-5 py-2 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink"
          >
            Done
          </button>
        </div>
      </div>
    </AnimatedModal>
  );
}

'use client';

import React, { useState } from 'react';
import { FileCheck2, UploadCloud } from 'lucide-react';

export interface FileDropzoneProps {
  accept: string;
  onFileSelect: (file: File) => void;
  label: string;
  hint?: string;
  selectedFileName?: string | null;
  busy?: boolean;
  busyLabel?: string;
  disabled?: boolean;
  capture?: 'environment' | 'user';
  className?: string;
}

/** Tap or drag-and-drop file upload card with accepted-types hint and selected file display. */
export function FileDropzone({
  accept,
  onFileSelect,
  label,
  hint,
  selectedFileName,
  busy = false,
  busyLabel = 'Working...',
  disabled = false,
  capture,
  className = '',
}: FileDropzoneProps) {
  const [dragging, setDragging] = useState(false);

  function handleFiles(files: FileList | null) {
    const file = files?.[0];
    if (file && !disabled && !busy) {
      onFileSelect(file);
    }
  }

  return (
    <label
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled && !busy) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        handleFiles(e.dataTransfer.files);
      }}
      className={`flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed p-4 text-center transition ${
        dragging
          ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/40'
          : 'border-slate-300 bg-slate-50/70 hover:border-sky-400 hover:bg-sky-50/40 dark:border-slate-700 dark:bg-slate-800/50 dark:hover:border-sky-600 dark:hover:bg-slate-800'
      } ${disabled || busy ? 'cursor-not-allowed opacity-60' : ''} ${className}`}
    >
      {selectedFileName && !busy ? (
        <FileCheck2 className="h-6 w-6 text-emerald-500" />
      ) : (
        <UploadCloud className="h-6 w-6 text-sky-500" />
      )}
      <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
        {busy ? busyLabel : selectedFileName ? `Selected: ${selectedFileName}` : label}
      </div>
      {hint && <div className="text-[11px] text-slate-500 dark:text-slate-400">{hint}</div>}
      <input
        type="file"
        accept={accept}
        capture={capture}
        disabled={disabled || busy}
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
        className="sr-only"
      />
    </label>
  );
}

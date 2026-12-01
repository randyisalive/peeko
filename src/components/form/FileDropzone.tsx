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
      className={`flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[22px] border-2 border-dashed p-4 text-center transition ${
        dragging
          ? 'border-ny-guava bg-ny-pink-soft/60'
          : 'border-ny-field bg-ny-bg hover:border-ny-guava hover:bg-ny-pink-soft/30'
      } ${disabled || busy ? 'cursor-not-allowed opacity-60' : ''} ${className}`}
    >
      {selectedFileName && !busy ? (
        <FileCheck2 className="h-6 w-6 text-ny-mint-text" />
      ) : (
        <UploadCloud className="h-6 w-6 text-ny-guava" />
      )}
      <div className="text-xs font-bold text-ny-text">
        {busy ? busyLabel : selectedFileName ? `Selected: ${selectedFileName}` : label}
      </div>
      {hint && <div className="text-[11px] text-ny-muted">{hint}</div>}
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

"use client";

import { useRef, useState, type DragEvent } from "react";
import { Button } from "../../components/ui/Button";

interface UploadDropzoneProps {
  disabled: boolean;
  progress: number | null;
  onFileChosen: (file: File) => void;
}

/** Drag a file onto the box, or press the button; both paths use the same keyboard-reachable input. */
export function UploadDropzone({ disabled, progress, onFileChosen }: UploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files.item(0);
    if (file && !disabled) onFileChosen(file);
  }

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={`flex flex-col items-center gap-2 rounded-lg border-2 border-dashed p-5 text-center ${isDragging ? "border-brand-600 bg-brand-50" : "border-slate-300 bg-white"}`}
    >
      <p className="text-sm text-slate-700">Drop a PDF, Word, text or Markdown file here</p>
      <p className="text-xs text-slate-500">Up to 20 MB</p>
      <input
        ref={inputRef}
        type="file"
        className="sr-only"
        aria-label="Choose a document to upload"
        accept=".pdf,.docx,.txt,.md,.markdown"
        disabled={disabled}
        onChange={(event) => {
          const file = event.target.files?.item(0);
          event.target.value = "";
          if (file) onFileChosen(file);
        }}
      />
      <Button variant="secondary" disabled={disabled} onClick={() => inputRef.current?.click()}>
        Choose a file
      </Button>
      {progress !== null && (
        <div className="mt-1 w-full max-w-xs">
          <div
            role="progressbar"
            aria-label="Upload progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            className="h-2 w-full overflow-hidden rounded-full bg-slate-200"
          >
            <div
              className="h-full bg-brand-600 transition-[width]"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="mt-1 text-xs text-slate-600">Uploading… {progress}%</p>
        </div>
      )}
    </div>
  );
}

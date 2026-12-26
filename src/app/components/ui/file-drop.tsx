import { useRef, type ReactNode } from 'react';
import { Button } from './button';

interface FileDropProps {
  icon: ReactNode;
  /** Content of the "open file" button. */
  buttonLabel: ReactNode;
  accept: string;
  /** Which dropped files qualify; the first match is used. Default: any. */
  matches?: (file: File) => boolean;
  onFile: (file: File) => void;
  children: ReactNode;
}

/** Dashed drop zone for a single file with an "open" button. */
export function FileDrop({ icon, buttonLabel, accept, matches = () => true, onFile, children }: FileDropProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div
      className="flex flex-col items-center gap-2 rounded-md border border-dashed border-line p-4 text-center text-xs text-muted"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const f = Array.from(e.dataTransfer.files).find(matches);
        if (f) onFile(f);
      }}
    >
      {icon}
      {children}
      <Button size="sm" variant="outline" onClick={() => inputRef.current?.click()}>
        {buttonLabel}
      </Button>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = '';
        }}
      />
    </div>
  );
}

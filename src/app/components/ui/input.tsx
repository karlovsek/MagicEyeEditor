import * as React from 'react';
import { cn } from '@/app/lib/cn';

export function Input({ className, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      className={cn(
        'h-8 w-full rounded-md border border-line bg-ink px-2.5 text-sm text-text placeholder:text-muted focus-visible:border-accent focus-visible:outline-none disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}

interface NumberInputProps extends Omit<React.ComponentProps<'input'>, 'value' | 'onChange' | 'type'> {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
}

/** Commits on blur/Enter so typing a partial number does not thrash the store. */
export function NumberInput({ value, onChange, min, max, step, className, ...props }: NumberInputProps) {
  const [text, setText] = React.useState(String(value));
  const [seen, setSeen] = React.useState(value);
  // Reset the draft when the committed value changes from outside (derived state, set during render).
  if (value !== seen) {
    setSeen(value);
    setText(String(value));
  }
  const commit = () => {
    let n = Number(text);
    if (!Number.isFinite(n)) return setText(String(value));
    if (min !== undefined) n = Math.max(min, n);
    if (max !== undefined) n = Math.min(max, n);
    if (n !== value) onChange(n);
    else setText(String(value));
  };
  return (
    <Input
      type="number"
      inputMode="decimal"
      value={text}
      min={min}
      max={max}
      step={step}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
      }}
      className={cn('tabular-nums', className)}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      className={cn(
        'min-h-20 w-full rounded-md border border-line bg-ink px-2.5 py-2 text-sm text-text placeholder:text-muted focus-visible:border-accent focus-visible:outline-none',
        className,
      )}
      {...props}
    />
  );
}

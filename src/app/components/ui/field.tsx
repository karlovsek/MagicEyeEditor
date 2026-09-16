import * as React from 'react';
import { cn } from '@/app/lib/cn';

interface FieldProps {
  label: string;
  /** Right-aligned readout, e.g. the current value. */
  value?: React.ReactNode;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}

/** Label row + control. Used for every slider/select in the side panels. */
export function Field({ label, value, hint, className, children }: FieldProps) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-muted">{label}</span>
        {value !== undefined && <span className="text-text">{value}</span>}
      </div>
      {children}
      {hint && <p className="text-[11px] leading-snug text-muted">{hint}</p>}
    </div>
  );
}

interface SectionProps {
  title: string;
  children: React.ReactNode;
  className?: string;
  action?: React.ReactNode;
}

/** A group of related controls; the rule above encodes the grouping. */
export function Section({ title, children, className, action }: SectionProps) {
  return (
    <section className={cn('flex flex-col gap-3 border-t border-line pt-3 first:border-t-0 first:pt-0', className)}>
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

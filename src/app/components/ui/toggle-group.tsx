import { ToggleGroup as ToggleGroupPrimitive } from 'radix-ui';
import { cn } from '@/app/lib/cn';

interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
  title?: string;
}

interface SegmentedProps<T extends string> {
  value: T;
  onValueChange: (v: T) => void;
  options: readonly SegmentedOption<T>[];
  className?: string;
  size?: 'sm' | 'md';
  'aria-label'?: string;
}

/** Single-choice segmented control. */
export function Segmented<T extends string>({ value, onValueChange, options, className, size = 'md', ...rest }: SegmentedProps<T>) {
  return (
    <ToggleGroupPrimitive.Root
      type="single"
      value={value}
      onValueChange={(v) => v && onValueChange(v as T)}
      aria-label={rest['aria-label']}
      className={cn('inline-flex rounded-md border border-line bg-ink p-0.5', className)}
    >
      {options.map((o) => (
        <ToggleGroupPrimitive.Item
          key={o.value}
          value={o.value}
          title={o.title}
          className={cn(
            'flex flex-1 items-center justify-center gap-1.5 rounded-[5px] px-2.5 font-medium text-muted transition-colors hover:text-text data-[state=on]:bg-raised data-[state=on]:text-text [&_svg]:size-4',
            size === 'sm' ? 'h-6 text-xs' : 'h-7 text-sm',
          )}
        >
          {o.label}
        </ToggleGroupPrimitive.Item>
      ))}
    </ToggleGroupPrimitive.Root>
  );
}

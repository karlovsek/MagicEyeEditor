import { Select as SelectPrimitive } from 'radix-ui';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/app/lib/cn';

export interface SelectOption<T extends string> {
  value: T;
  label: string;
  description?: string;
}

interface SimpleSelectProps<T extends string> {
  value: T;
  onValueChange: (v: T) => void;
  options: readonly SelectOption<T>[];
  className?: string;
  disabled?: boolean;
  'aria-label'?: string;
}

export function SimpleSelect<T extends string>({
  value,
  onValueChange,
  options,
  className,
  disabled,
  ...rest
}: SimpleSelectProps<T>) {
  return (
    <SelectPrimitive.Root value={value} onValueChange={(v) => onValueChange(v as T)} disabled={disabled}>
      <SelectPrimitive.Trigger
        aria-label={rest['aria-label']}
        className={cn(
          'flex h-8 w-full items-center justify-between gap-2 rounded-md border border-line bg-ink px-2.5 text-sm text-text focus-visible:border-accent focus-visible:outline-none disabled:opacity-50 [&>span]:truncate',
          className,
        )}
      >
        <SelectPrimitive.Value />
        <SelectPrimitive.Icon>
          <ChevronDown className="size-4 text-muted" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={4}
          className="z-50 max-h-80 min-w-(--radix-select-trigger-width) overflow-hidden rounded-md border border-line bg-panel shadow-xl"
        >
          <SelectPrimitive.Viewport className="p-1">
            {options.map((o) => (
              <SelectPrimitive.Item
                key={o.value}
                value={o.value}
                className="relative flex cursor-default flex-col rounded-sm py-1.5 pr-2 pl-7 text-sm outline-none select-none data-[highlighted]:bg-raised"
              >
                <SelectPrimitive.ItemIndicator className="absolute top-2 left-2">
                  <Check className="size-3.5 text-accent" />
                </SelectPrimitive.ItemIndicator>
                <SelectPrimitive.ItemText>{o.label}</SelectPrimitive.ItemText>
                {o.description && <span className="text-[11px] text-muted">{o.description}</span>}
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}

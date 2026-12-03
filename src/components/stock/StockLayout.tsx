import type { ReactNode } from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BlockTag, TAGS, TAG_CONFIG } from '@/lib/categoryUtils';
import type { CustomTag } from '@/hooks/useCustomTags';
import { cn } from '@/lib/utils';

/** Shared look for the タスク / 予定 / メモ / あとで lists: a ruled heading, a flat filter row, ruled rows. */

export const stockRowClass = 'border-b border-border py-3.5';
export const stockMetaClass = 'mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground';

export function stockImageGridClass(count: number, hasContent: boolean) {
  const size = count === 1 ? 'grid-cols-1 max-w-[10rem]' : count === 2 ? 'grid-cols-2 max-w-xs' : 'grid-cols-3 max-w-sm';
  return `grid gap-2 ${hasContent ? 'mt-3' : ''} ${size}`;
}

export function StockHeader({ title, summary, onAdd, children }: {
  title: string;
  summary?: ReactNode;
  onAdd: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="flex items-end justify-between gap-3 border-b border-foreground pb-2">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-3">
        <h2 className="text-xl font-bold text-foreground">{title}</h2>
        {summary && <p className="text-xs text-muted-foreground">{summary}</p>}
      </div>
      <div className="flex flex-shrink-0 items-center gap-2">
        {children}
        <Button size="sm" onClick={onAdd} className="gap-1 px-3 font-bold">
          <Plus className="h-4 w-4" />
          追加
        </Button>
      </div>
    </div>
  );
}

export function StockFilterRow({ children, onClear }: { children: ReactNode; onClear?: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-border py-3">
      {children}
      {onClear && (
        <button
          type="button"
          onClick={onClear}
          className="inline-flex h-9 items-center gap-1 rounded-md text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="h-3.5 w-3.5" />
          フィルタをクリア
        </button>
      )}
    </div>
  );
}

export function FilterField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

export function SegmentedFilter<T extends string>({ value, onChange, options }: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <div className="inline-flex rounded-lg bg-muted p-0.5">
      {options.map(option => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            'h-8 rounded-md px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            value === option.value
              ? 'bg-background font-bold text-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function StockEmpty({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="border-b border-border py-12 text-center">
      <p className="text-muted-foreground">{title}</p>
      {hint && <p className="mt-1 text-sm text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Tags read as plain "#label" text; colour is not used to carry meaning. */
export function TagText({ tag, customTags }: { tag: string | null; customTags: CustomTag[] }) {
  if (!tag) return null;
  const label = TAGS.includes(tag as BlockTag)
    ? TAG_CONFIG[tag as BlockTag].label
    : customTags.find(t => t.id === tag)?.name;
  return label ? <span>#{label}</span> : null;
}

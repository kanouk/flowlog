import { cn } from '@/lib/utils';

/** The FlowLog mark: one flowing line heading to a dot for "now". Takes the primary colour unless told otherwise. */
export function Logo({ className, title }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      className={cn('text-primary', className)}
    >
      <path
        d="M6 36 C 12 22, 22 22, 27 33 S 40 46, 46 33"
        fill="none"
        stroke="currentColor"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <circle cx="55" cy="33" r="4.5" fill="currentColor" />
    </svg>
  );
}

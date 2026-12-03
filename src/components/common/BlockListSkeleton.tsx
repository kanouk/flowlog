import { Skeleton } from '@/components/ui/skeleton';

interface BlockListSkeletonProps {
  rows?: number;
}

export function BlockListSkeleton({ rows = 4 }: BlockListSkeletonProps) {
  return (
    <div className="pt-5" aria-busy="true" aria-label="読み込み中">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="grid grid-cols-[5.25rem_minmax(0,1fr)] border-b border-border py-3.5">
          <Skeleton className="h-4 w-10" />
          <div className="space-y-2">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-24" />
          </div>
        </div>
      ))}
    </div>
  );
}

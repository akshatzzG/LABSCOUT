import { Skeleton } from '@/components/ui';

/** Shown only while a lazy route resolves on first paint. */
export function AppLoading() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas" aria-busy="true">
      <div className="flex flex-col items-center gap-3">
        <Skeleton className="h-9 w-36" />
        <Skeleton className="h-3 w-24" />
        <span className="sr-only">Loading LabScout…</span>
      </div>
    </div>
  );
}

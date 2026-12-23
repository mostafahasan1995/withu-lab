import { Panel } from "@/components/dashboard/panel";

/** Loading rows of a list page (the properties approvals list): six pulsing lines. */
export function SkeletonRows({ label }: { label?: string }) {
  return (
    <Panel aria-busy="true" data-state="loading" className="flex flex-col gap-3">
      {label ? (
        <span className="sr-only" role="status">
          {label}
        </span>
      ) : null}
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} aria-hidden="true" className="flex animate-pulse items-center gap-3 py-2">
          <span className="size-9 shrink-0 rounded-md bg-muted" />
          <span className="flex flex-1 flex-col gap-2">
            <span className="h-3 w-1/3 rounded-sm bg-muted" />
            <span className="h-3 w-1/2 rounded-sm bg-muted" />
          </span>
          <span className="h-6 w-20 rounded-md bg-muted" />
        </div>
      ))}
    </Panel>
  );
}

import { SkeletonCards } from "@/components/bookings/bookings-list";

/** First visit of the bookings pages, while the server reads them. No messages here (see SkeletonCards). */
export default function Loading() {
  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <div aria-hidden="true" className="flex flex-col gap-3">
        <span className="h-8 w-48 animate-pulse rounded-md bg-muted" />
        <span className="h-4 w-24 animate-pulse rounded-md bg-muted" />
      </div>
      <SkeletonCards />
    </div>
  );
}

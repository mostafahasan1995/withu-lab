import { SkeletonRows } from "@/components/business/bookings/bookings-table";

/** While the server reads the owner's data. No messages here (see SkeletonRows). */
export default function Loading() {
  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <div aria-hidden="true" className="flex flex-col gap-3">
        <span className="h-8 w-48 animate-pulse rounded-md bg-muted" />
        <span className="h-4 w-72 max-w-full animate-pulse rounded-md bg-muted" />
      </div>
      <SkeletonRows />
    </div>
  );
}

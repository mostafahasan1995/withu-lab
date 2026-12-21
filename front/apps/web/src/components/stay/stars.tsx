import { cn } from "@withu/ui";
import { StarIcon } from "@/components/site/icons";

/** Five stars, the first `round(rating)` filled (the design's orange). */
export function Stars({
  rating,
  label,
  className,
}: {
  rating: number;
  label: string;
  className?: string;
}) {
  const filled = Math.round(rating);
  return (
    <span role="img" aria-label={label} className={cn("flex shrink-0 gap-1", className)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <StarIcon
          key={n}
          className={cn("size-4", n <= filled ? "text-highlight" : "text-highlight/30")}
        />
      ))}
    </span>
  );
}

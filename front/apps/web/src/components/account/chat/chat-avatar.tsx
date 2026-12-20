import { cn } from "@withu/ui";

/** A chat party's avatar: their photo, or the first letter of their name on a tinted circle. */
export function ChatAvatar({
  name,
  src,
  size = "md",
}: {
  name: string | null;
  src: string | null;
  size?: "md" | "lg";
}) {
  const box = size === "lg" ? "size-11" : "size-10";
  const initial = (name ?? "").trim().charAt(0) || "؟";
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- same-origin /media proxy, not optimized
      <img
        src={src}
        alt=""
        className={cn(box, "shrink-0 rounded-full object-cover")}
        loading="lazy"
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        box,
        "flex shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary",
      )}
    >
      {initial}
    </span>
  );
}

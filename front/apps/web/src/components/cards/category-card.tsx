import { cn } from "@withu/ui";
import Image from "next/image";
import { ArrowUpOutIcon } from "@/components/site/icons";
import { Link } from "@/i18n/navigation";
import type { StayCategory } from "@/lib/catalog/types";

type Props = { category: StayCategory; href: string; className?: string };

/** Full-photo stay type card with title, line and an arrow, as on the home page. */
export function CategoryCard({ category, href, className }: Props) {
  return (
    <Link
      href={href}
      className={cn(
        "group relative flex aspect-[416/438] overflow-hidden rounded-2xl bg-muted text-overlay-foreground",
        className,
      )}
    >
      <Image
        src={category.image}
        alt=""
        fill
        sizes="(min-width: 1440px) 28.89vw, (min-width: 1280px) 416px, (min-width: 640px) 50vw, 100vw"
        className="absolute inset-0 size-full object-cover transition-transform duration-(--duration-slow) group-hover:scale-[1.04]"
      />
      <span
        aria-hidden="true"
        className="absolute inset-0 bg-linear-to-t from-scrim/85 via-scrim/20 via-45% to-transparent"
      />
      <span className="relative mt-auto flex w-full items-end justify-between gap-4 p-5 md:p-[1.875rem]">
        <span>
          <span className="block text-2xl leading-tight font-bold">{category.title}</span>
          <span className="mt-1.5 block text-sm opacity-85">{category.description}</span>
        </span>
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-full border border-overlay-foreground/70 transition-colors group-hover:bg-overlay-foreground group-hover:text-foreground"
        >
          <ArrowUpOutIcon className="size-4" />
        </span>
      </span>
    </Link>
  );
}

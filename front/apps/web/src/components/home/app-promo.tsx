import { Logo } from "@withu/theme/logo";
import { cn } from "@withu/ui";
import Image from "next/image";
import { AppleIcon, MenuIcon, PlayStoreIcon, SparkleIcon } from "@/components/site/icons";

/**
 * Store badges. TODO: the apps are not published yet, so the badges are not links; set the store
 * URLs here when they exist.
 */
export function AppStoreButtons({
  className,
  googleTop,
  appleTop,
  soon,
}: {
  className?: string;
  googleTop: string;
  appleTop: string;
  soon: string;
}) {
  const stores = [
    { name: "Google Play", top: googleTop, Icon: PlayStoreIcon },
    { name: "App Store", top: appleTop, Icon: AppleIcon },
  ];
  return (
    <ul className={cn("flex flex-wrap gap-3", className)}>
      {stores.map(({ name, top, Icon }) => (
        <li key={name}>
          <span
            title={soon}
            className="flex h-[50px] min-w-[168px] items-center justify-between gap-4 rounded-xl bg-footer px-4 text-footer-foreground"
          >
            <span className="flex flex-col leading-tight">
              <span className="text-[10px] text-footer-muted">{top}</span>
              <span lang="en" className="text-[1.0625rem] font-bold">
                {name}
              </span>
            </span>
            <Icon className="size-6 shrink-0" strokeWidth={1.5} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Tilted phone over two soft circles, drawn with tokens so it follows the theme. */
export function PhoneMockup({ chip, alt }: { chip: string; alt: string }) {
  return (
    <div role="img" aria-label={alt} className="relative mx-auto h-[470px] w-full max-w-[460px]">
      <span
        aria-hidden="true"
        className="absolute inset-0 m-auto size-[340px] rounded-full sm:size-[440px] bg-accent"
      />
      <span
        aria-hidden="true"
        className="absolute inset-0 m-auto size-[280px] rounded-full sm:size-[360px] bg-accent-strong/60"
      />
      <div className="absolute inset-0 m-auto h-[440px] w-[214px] rotate-[6deg] rounded-[34px] border-[7px] border-footer bg-card shadow-xl">
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-0 mx-auto h-[18px] w-[78px] rounded-b-xl bg-footer"
        />
        <div dir="ltr" className="flex items-center justify-between px-4 pt-7">
          <Logo className="h-[15px]!" />
          <MenuIcon className="size-4 text-foreground" />
        </div>
        <div className="relative mx-2.5 mt-4 h-[140px] overflow-hidden rounded-xl">
          {/* TODO: placeholder screenshot cut from the design export. */}
          <Image
            src="/mock/app-screen.webp"
            alt=""
            fill
            sizes="190px"
            className="absolute inset-0 size-full object-cover"
          />
        </div>
      </div>
      <p className="absolute end-0 bottom-[70px] flex rotate-[-6deg] items-center gap-2 rounded-xl bg-card px-4 py-3 text-sm font-bold text-primary shadow-xl sm:end-4">
        <SparkleIcon className="size-4 text-highlight" strokeWidth={1.5} />
        {chip}
      </p>
    </div>
  );
}

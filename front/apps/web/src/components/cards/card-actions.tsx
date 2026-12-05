"use client";

import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { HeartIcon, ShareIcon } from "@/components/site/icons";

const roundButton =
  "relative z-10 flex size-10 items-center justify-center rounded-full bg-card text-foreground shadow-sm transition-colors duration-(--duration-fast) hover:text-primary";

/** Share button: the system share sheet where there is one, otherwise copies the link. */
export function ShareButton({ path, title }: { path: string; title: string }) {
  const t = useTranslations("web.cards");
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = new URL(path, window.location.origin).toString();
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // The user closed the share sheet or the clipboard is blocked: nothing to do.
    }
  }

  return (
    <button
      type="button"
      onClick={share}
      aria-label={copied ? t("copied") : t("share")}
      title={copied ? t("copied") : t("share")}
      className={roundButton}
    >
      <ShareIcon className="size-[1.125rem]" strokeWidth={1.75} />
    </button>
  );
}

/**
 * Favourite toggle. TODO: saving favourites needs a signed-in user and the
 * /ordinaries/favorite routes; for now it only toggles on the page.
 */
export function FavouriteButton() {
  const t = useTranslations("web.cards");
  const [saved, setSaved] = useState(false);
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={saved ? t("saved") : t("save")}
      title={saved ? t("saved") : t("save")}
      onClick={() => setSaved((v) => !v)}
      className={cn(roundButton, saved && "text-primary")}
    >
      <HeartIcon
        className="size-[1.125rem]"
        strokeWidth={1.75}
        fill={saved ? "currentColor" : "none"}
      />
    </button>
  );
}

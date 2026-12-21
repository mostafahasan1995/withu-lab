"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { FavouriteHeart } from "@/components/cards/favourite-heart";
import { ShareIcon } from "@/components/site/icons";

const pill =
  "inline-flex h-11 items-center gap-2 rounded-xl border border-border bg-card px-6 text-sm font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-60";

/**
 * "حفظ" and "مشاركة" of the stay header. "حفظ" is the heart of the stay cards (design A08): a guest
 * goes to the user sign-in and comes back here; a user picks the lists in «إضافة الى». Sharing
 * uses the system share sheet, else copies the link.
 */
export function StayHeaderActions({
  unitId,
  title,
  saved,
}: {
  unitId: string;
  title: string;
  /** In one of the signed-in user's lists (read with the unit). */
  saved: boolean;
}) {
  const t = useTranslations("web.stay");
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = window.location.href.split("#")[0] ?? window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // The share sheet was closed or the clipboard is blocked: nothing to do.
    }
  }

  return (
    <div className="flex shrink-0 items-center gap-2">
      <FavouriteHeart unitId={unitId} title={title} variant="pill" initialSaved={saved} />
      <button type="button" onClick={share} className={pill} aria-live="polite">
        <ShareIcon className="size-5" strokeWidth={1.75} />
        {copied ? t("copied") : t("share")}
      </button>
    </div>
  );
}

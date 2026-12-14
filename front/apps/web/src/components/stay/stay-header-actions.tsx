"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { HeartIcon, ShareIcon } from "@/components/site/icons";
import { useRouter } from "@/i18n/navigation";
import { setFavouriteAction } from "@/lib/stays/stay-actions";

const pill =
  "inline-flex h-11 items-center gap-2 rounded-xl border border-border bg-card px-6 text-sm font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-60";

/**
 * "حفظ" and "مشاركة" of the stay header. Saving needs a user session: a guest goes to the user
 * sign-in and comes back here. Sharing uses the system share sheet, else copies the link.
 */
export function StayHeaderActions({
  unitId,
  title,
  saved: initial,
  loginHref,
}: {
  unitId: string;
  title: string;
  saved: boolean;
  /** The user sign-in with `next` back to this page; null when a user is signed in. */
  loginHref: string | null;
}) {
  const t = useTranslations("web.stay");
  const locale = useLocale();
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);

  function toggle() {
    if (loginHref) {
      window.location.assign(loginHref);
      return;
    }
    const next = !saved;
    setSaved(next);
    setFailed(false);
    start(async () => {
      const result = await setFavouriteAction({
        locale,
        unitId,
        save: next,
        listName: t("favouritesList"),
      });
      if (!result.ok) {
        setSaved(!next);
        setFailed(true);
        if (result.error === "session") router.refresh();
      }
    });
  }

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
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        aria-pressed={saved}
        data-favourite={saved ? "saved" : "not-saved"}
        title={loginHref ? t("saveHint") : undefined}
        className={cn(pill, saved && "border-primary text-primary", failed && "border-destructive")}
      >
        <HeartIcon className="size-5" strokeWidth={1.75} fill={saved ? "currentColor" : "none"} />
        {saved ? t("saved") : t("save")}
      </button>
      <button type="button" onClick={share} className={pill} aria-live="polite">
        <ShareIcon className="size-5" strokeWidth={1.75} />
        {copied ? t("copied") : t("share")}
      </button>
    </div>
  );
}

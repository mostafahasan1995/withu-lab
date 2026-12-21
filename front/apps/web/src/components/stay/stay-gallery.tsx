"use client";

import { cn } from "@withu/ui";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { ChevronEndIcon, ChevronStartIcon, CloseIcon, GridIcon } from "@/components/site/icons";
import { VideoIcon } from "./stay-icons";

const pillButton =
  "inline-flex h-11 items-center gap-2 rounded-xl bg-card px-5 text-sm font-bold text-primary shadow-sm transition-colors hover:bg-accent";

/**
 * Photos of the stay: the main photo (with its "n / N" counter and arrows) and four more beside
 * it on wide screens; "عرض الصور" opens every photo, "عرض الفيديو" (only with a video) plays it.
 */
export function StayGallery({
  photos,
  video,
  title,
}: {
  photos: string[];
  video: string | null;
  title: string;
}) {
  const t = useTranslations("web.stay.gallery");
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState<"photos" | "video" | null>(null);
  const total = photos.length;
  const step = (delta: number) => setIndex((i) => (i + delta + total) % total);
  const side = photos.slice(1, 5);

  if (!total) {
    return (
      <section
        aria-label={t("label")}
        data-gallery="empty"
        className="flex h-60 items-center justify-center rounded-3xl bg-muted text-sm text-muted-foreground"
      >
        {t("noPhotos")}
      </section>
    );
  }

  return (
    <section aria-label={t("label")} data-gallery={total} className="relative">
      <div className="grid h-[17rem] gap-3 overflow-hidden rounded-3xl sm:h-[26rem] lg:h-[clamp(26rem,41vw,49.5rem)] lg:grid-cols-4 lg:grid-rows-2">
        <div
          className={cn(
            "relative overflow-hidden bg-muted lg:row-span-2",
            side.length ? "lg:col-span-2" : "lg:col-span-4",
          )}
        >
          <Image
            src={photos[index]!}
            alt={t("photo", { n: index + 1, total })}
            fill
            priority
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="absolute inset-0 size-full object-cover"
            data-main-photo={index + 1}
          />
          <span
            dir="ltr"
            data-photo-counter
            className="absolute start-4 top-4 rounded-full bg-foreground/45 px-5 py-2 text-sm font-bold text-overlay-foreground backdrop-blur-sm sm:start-6 sm:top-6"
          >
            {t("counter", { current: index + 1, total })}
          </span>
          {total > 1 ? (
            <div className="absolute inset-x-4 top-1/2 flex -translate-y-1/2 justify-between">
              <button
                type="button"
                onClick={() => step(-1)}
                aria-label={t("prev")}
                className="flex size-10 items-center justify-center rounded-full bg-card/90 text-foreground shadow-sm hover:bg-card"
              >
                <ChevronStartIcon className="size-5" />
              </button>
              <button
                type="button"
                onClick={() => step(1)}
                aria-label={t("next")}
                className="flex size-10 items-center justify-center rounded-full bg-card/90 text-foreground shadow-sm hover:bg-card"
              >
                <ChevronEndIcon className="size-5" />
              </button>
            </div>
          ) : null}
        </div>
        {side.map((src, i) => (
          <button
            key={src}
            type="button"
            onClick={() => setIndex(i + 1)}
            aria-label={t("photo", { n: i + 2, total })}
            className={cn(
              "relative hidden overflow-hidden bg-muted lg:block",
              sideCell(side.length, i),
            )}
          >
            <Image
              src={src}
              alt=""
              fill
              sizes="25vw"
              className="absolute inset-0 size-full object-cover transition-transform duration-(--duration-slow) hover:scale-[1.03]"
            />
          </button>
        ))}
      </div>
      <div className="absolute end-4 bottom-4 flex flex-wrap gap-3 sm:end-7 sm:bottom-6">
        <button type="button" onClick={() => setOpen("photos")} className={pillButton}>
          <GridIcon className="size-5" strokeWidth={1.75} />
          {t("allPhotos")}
        </button>
        {video ? (
          <button type="button" onClick={() => setOpen("video")} className={pillButton}>
            <VideoIcon className="size-5" />
            {t("video")}
          </button>
        ) : null}
      </div>
      {open ? (
        <MediaDialog
          title={open === "video" ? t("videoTitle") : t("photosTitle", { count: total })}
          closeLabel={t("close")}
          onClose={() => setOpen(null)}
          kind={open}
        >
          {open === "video" && video ? (
            <video
              src={video}
              controls
              playsInline
              preload="metadata"
              aria-label={title}
              className="max-h-[75vh] w-full rounded-xl bg-foreground"
            />
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {photos.map((src, i) => (
                <li
                  key={src}
                  className={cn(
                    "relative aspect-[4/3] overflow-hidden rounded-xl bg-muted",
                    i === 0 && "sm:col-span-2",
                  )}
                >
                  <Image
                    src={src}
                    alt={t("photo", { n: i + 1, total })}
                    fill
                    sizes="(min-width: 640px) 50vw, 100vw"
                    className="absolute inset-0 size-full object-cover"
                  />
                </li>
              ))}
            </ul>
          )}
        </MediaDialog>
      ) : null}
    </section>
  );
}

/** Grid cell of a side photo, so 1 to 4 of them fill the half beside the main photo. */
function sideCell(count: number, index: number): string | undefined {
  if (count === 1) return "lg:col-span-2 lg:row-span-2";
  if (count === 2) return "lg:col-span-2";
  if (count === 3 && index === 2) return "lg:col-span-2";
  return undefined;
}

function MediaDialog({
  title,
  closeLabel,
  onClose,
  kind,
  children,
}: {
  title: string;
  closeLabel: string;
  onClose: () => void;
  kind: "photos" | "video";
  children: React.ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      data-media-dialog={kind}
      onClose={onClose}
      className="m-auto max-h-[92vh] w-[calc(100%-2rem)] max-w-5xl overflow-y-auto rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-xl backdrop:bg-scrim/60 sm:p-6"
    >
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 id={titleId} className="text-lg font-bold">
          {title}
        </h2>
        <button
          type="button"
          onClick={() => dialog.current?.close()}
          aria-label={closeLabel}
          className="flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-accent"
        >
          <CloseIcon className="size-5" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

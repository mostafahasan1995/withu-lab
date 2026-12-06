"use client";

import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { ImageIcon, PencilIcon, TrashIcon } from "./settings-icons";

/** What the form sends: a new file, or the current image kept (or neither: none). */
export type ImageChoice = { file: File | null; keepCurrent: boolean };

type Props = {
  /** Id of the file input (the field's label points at it). */
  id: string;
  /** Accepted MIME types. */
  accept: readonly string[];
  /** The stored image (`/media/...`), shown until it is replaced or removed. */
  current: string | null;
  choice: ImageChoice;
  onChange: (choice: ImageChoice) => void;
  dropTitle: string;
  hint: string;
  /** The preview's shape: a wide banner or a small square icon. */
  shape: "wide" | "square";
  invalid?: boolean;
  describedBy?: string;
};

/**
 * Image of a form (design: banner dialogs): a drop zone that also opens the file picker, or the
 * chosen / current image with "change" and "remove" buttons. The file itself is checked by the
 * form (type and size) before it is sent.
 */
export function ImageField({
  id,
  accept,
  current,
  choice,
  onChange,
  dropTitle,
  hint,
  shape,
  invalid,
  describedBy,
}: Props) {
  const t = useTranslations("admin.settings.image");
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  // Object URL of the picked file, made when it is picked and freed when it is replaced.
  const [picked, setPicked] = useState<{ file: File; url: string } | null>(null);
  const pickedUrl = useRef<string | null>(null);
  useEffect(() => () => {
    if (pickedUrl.current) URL.revokeObjectURL(pickedUrl.current);
  }, []);

  const take = (file: File | undefined) => {
    if (!file) return;
    if (pickedUrl.current) URL.revokeObjectURL(pickedUrl.current);
    const url = URL.createObjectURL(file);
    pickedUrl.current = url;
    setPicked({ file, url });
    onChange({ file, keepCurrent: false });
  };

  const clear = () => {
    if (pickedUrl.current) URL.revokeObjectURL(pickedUrl.current);
    pickedUrl.current = null;
    setPicked(null);
    if (input.current) input.current.value = "";
    onChange({ file: null, keepCurrent: false });
  };

  const src =
    choice.file && picked?.file === choice.file
      ? picked.url
      : choice.keepCurrent
        ? current
        : null;

  const fileInput = (
    <input
      ref={input}
      id={id}
      type="file"
      accept={accept.join(",")}
      className="sr-only"
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      onChange={(event) => take(event.target.files?.[0])}
    />
  );

  if (src) {
    return (
      <div
        className={cn(
          "relative overflow-hidden rounded-xl border border-border bg-muted",
          shape === "wide" ? "h-[8.5rem]" : "size-24",
        )}
        data-image-preview="true"
      >
        {fileInput}
        {/* eslint-disable-next-line @next/next/no-img-element -- same-origin /media or blob: URL */}
        <img
          src={src}
          alt={t("preview")}
          className={cn("size-full", shape === "wide" ? "object-cover" : "object-contain p-2")}
        />
        <div className="absolute bottom-3 end-3 flex gap-2">
          <button
            type="button"
            onClick={() => input.current?.click()}
            aria-label={t("change")}
            data-action="change-image"
            className="flex size-[1.875rem] items-center justify-center rounded-md bg-card text-info shadow-sm hover:bg-accent"
          >
            <PencilIcon className="size-4" />
          </button>
          <button
            type="button"
            onClick={clear}
            aria-label={t("remove")}
            data-action="remove-image"
            className="flex size-[1.875rem] items-center justify-center rounded-md bg-card text-destructive shadow-sm hover:bg-destructive/10"
          >
            <TrashIcon className="size-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      data-dropzone="true"
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        take(event.dataTransfer.files?.[0]);
      }}
      className={cn(
        "flex flex-col items-center gap-2 rounded-xl border border-dashed px-4 py-5 text-center transition-colors",
        over ? "border-primary bg-accent" : "border-border bg-muted/40",
        invalid && "border-destructive",
      )}
    >
      {fileInput}
      <span className="flex size-[2.375rem] items-center justify-center rounded-lg border border-border bg-card text-primary">
        <ImageIcon className="size-5" />
      </span>
      <p className="text-sm font-bold text-foreground">{dropTitle}</p>
      <p className="text-xs text-muted-foreground">{t("drop")}</p>
      <button
        type="button"
        onClick={() => input.current?.click()}
        data-action="choose-image"
        className="rounded-md px-2 py-1 text-sm font-bold text-primary hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {t("choose")}
      </button>
      <p className="text-[0.6875rem] text-muted-foreground" dir="ltr">
        {hint}
      </p>
    </div>
  );
}

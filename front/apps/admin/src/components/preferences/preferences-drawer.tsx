"use client";

import { cn } from "@withu/ui";
import type { Locale } from "@withu/i18n";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { CloseIcon, GlobeIcon, type IconComponent } from "@/components/icons";
import { usePathname, useRouter } from "@/i18n/navigation";
import {
  ACCENTS,
  applyPreferences,
  THEMES,
  type Accent,
  type Preferences,
  type Theme,
} from "@/lib/preferences";
import { CheckIcon, MonitorIcon, PaletteIcon, SlidersIcon } from "./icons";

export const PREFERENCES_ID = "admin-preferences";

/** Each language is written in its own language, in both locales (as in the design). */
const LANGUAGES: readonly { locale: Locale; name: string }[] = [
  { locale: "ar", name: "العربية" },
  { locale: "en", name: "English" },
];

type Props = {
  open: boolean;
  onClose: () => void;
  /** Theme and accent the server rendered (from the cookies). */
  initial: Preferences;
};

/**
 * The الإعدادات drawer (topbar ☰): language, light or dark, accent colour. Every choice applies
 * at once, there is no save button. A native modal <dialog> at the end side (left in Arabic,
 * right in English): focus moves into it, Escape and the backdrop close it, focus goes back.
 * It stays mounted while closed, so the choices survive closing and opening.
 */
export function PreferencesDrawer({ open, onClose, initial }: Props) {
  const t = useTranslations("admin.preferences");
  const locale = useLocale() as Locale;
  const pathname = usePathname();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [prefs, setPrefs] = useState(initial);
  const titleId = useId();

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) node.showModal();
    if (!open && node.open) node.close();
    if (!open) return;
    // The page behind does not scroll while the drawer is open.
    document.body.classList.add("overflow-hidden");
    return () => document.body.classList.remove("overflow-hidden");
  }, [open]);

  const update = (next: Preferences) => {
    setPrefs(next);
    applyPreferences(next);
  };

  const switchLanguage = (next: Locale) => {
    if (next === locale) return;
    // The whole page is rendered again in the other language (and direction): close first.
    onClose();
    // Same page in the other language; the query (filters, page) is kept.
    router.replace(`${pathname}${window.location.search}`, { locale: next });
  };

  return (
    <dialog
      ref={dialog}
      id={PREFERENCES_ID}
      aria-labelledby={titleId}
      data-drawer="preferences"
      onClose={onClose}
      onClick={(event) => {
        // A click on the backdrop lands on the <dialog> itself (its content fills it).
        if (event.target === event.currentTarget) onClose();
      }}
      className={cn(
        "fixed inset-y-0 end-0 start-auto m-0 h-dvh max-h-none w-[18.75rem] max-w-[85%] overflow-hidden border-0 bg-card p-0 text-card-foreground shadow-xl backdrop:bg-scrim/40",
        "transition-transform duration-(--duration-slow) ease-(--ease-standard) motion-reduce:transition-none ltr:starting:translate-x-full rtl:starting:-translate-x-full",
      )}
    >
      <div className="flex h-full flex-col">
        <header className="flex h-[3.875rem] shrink-0 items-center gap-3 border-b border-border px-4">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-sm bg-accent text-primary">
            <SlidersIcon className="size-4" />
          </span>
          <h2 id={titleId} className="flex-1 truncate text-lg font-bold text-foreground">
            {t("title")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <CloseIcon className="size-4" />
          </button>
        </header>

        <div className="flex-1 divide-y divide-border overflow-y-auto overscroll-contain px-4">
          <Section icon={GlobeIcon} title={t("language")} name="language">
            <div className="grid grid-cols-2 gap-2">
              {LANGUAGES.map((language) => {
                const checked = locale === language.locale;
                return (
                  <Choice
                    key={language.locale}
                    name="admin-preference-language"
                    value={language.locale}
                    checked={checked}
                    onSelect={() => switchLanguage(language.locale)}
                    className={cn(
                      "h-[2.0625rem] flex-row items-center justify-between gap-2 px-3",
                      checked ? "bg-accent" : "hover:bg-muted",
                    )}
                  >
                    <span
                      lang={language.locale}
                      dir="auto"
                      className={cn(
                        "truncate text-xs font-bold",
                        checked ? "text-primary" : "text-muted-foreground",
                      )}
                    >
                      {language.name}
                    </span>
                    <RadioDot checked={checked} />
                  </Choice>
                );
              })}
            </div>
          </Section>

          <Section icon={MonitorIcon} title={t("appearance")} name="theme">
            <div className="grid grid-cols-2 gap-2">
              {THEMES.map((theme) => {
                const checked = prefs.theme === theme;
                return (
                  <Choice
                    key={theme}
                    name="admin-preference-theme"
                    value={theme}
                    checked={checked}
                    onSelect={() => update({ ...prefs, theme })}
                    className={cn(
                      "flex-col gap-2 p-1.5",
                      checked ? "bg-accent ring-1 ring-primary" : "hover:bg-muted",
                    )}
                  >
                    <ThemePreview theme={theme} />
                    <span className="flex items-center justify-between gap-2 px-1 pb-0.5">
                      <span
                        className={cn(
                          "text-xs font-bold",
                          checked ? "text-primary" : "text-muted-foreground",
                        )}
                      >
                        {t(`themes.${theme}`)}
                      </span>
                      <RadioDot checked={checked} />
                    </span>
                  </Choice>
                );
              })}
            </div>
          </Section>

          <Section icon={PaletteIcon} title={t("colors")} name="accent">
            <div className="grid grid-cols-3 gap-x-2 gap-y-4">
              {ACCENTS.map((accent) => {
                const checked = prefs.accent === accent;
                return (
                  <Choice
                    key={accent}
                    name="admin-preference-accent"
                    value={accent}
                    checked={checked}
                    onSelect={() => update({ ...prefs, accent })}
                    className={cn(
                      "flex-col items-center gap-1.5 p-1 pb-1.5",
                      checked ? "ring-1 ring-primary" : "hover:bg-muted",
                    )}
                  >
                    <Swatch accent={accent} checked={checked} />
                    <span
                      className={cn(
                        "text-xs",
                        checked ? "font-bold text-primary" : "text-muted-foreground",
                      )}
                    >
                      {t(`accents.${accent}`)}
                    </span>
                  </Choice>
                );
              })}
            </div>
          </Section>
        </div>

        <footer className="flex h-8 shrink-0 items-center justify-center gap-1.5 border-t border-border px-4 text-[0.6875rem] text-muted-foreground">
          {t("appliesInstantly")}
          <CheckIcon className="size-3" />
        </footer>
      </div>
    </dialog>
  );
}

function Section({
  icon: Icon,
  title,
  name,
  children,
}: {
  icon: IconComponent;
  title: string;
  name: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className="flex flex-col gap-3 pb-6 pt-5" data-preference={name}>
      <h3 id={id} className="flex items-center gap-2 text-sm font-bold text-foreground">
        <Icon className="size-4 shrink-0 text-primary" />
        {title}
      </h3>
      <div role="radiogroup" aria-labelledby={id}>
        {children}
      </div>
    </section>
  );
}

/**
 * One option: a native radio (keyboard and screen readers for free), visually hidden, inside
 * the card that shows it. Picking it applies the choice.
 */
function Choice({
  name,
  value,
  checked,
  onSelect,
  className,
  children,
}: {
  name: string;
  value: string;
  checked: boolean;
  onSelect: () => void;
  className: string;
  children: ReactNode;
}) {
  return (
    <label
      data-option={value}
      data-checked={checked ? "" : undefined}
      className={cn(
        "flex cursor-pointer rounded-md border transition-colors duration-(--duration-fast) has-focus-visible:ring-2 has-focus-visible:ring-ring",
        checked ? "border-primary" : "border-border bg-card",
        className,
      )}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onSelect}
        className="sr-only"
      />
      {children}
    </label>
  );
}

function RadioDot({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "size-3 shrink-0 rounded-full border",
        checked ? "border-primary bg-primary" : "border-border bg-card",
      )}
    />
  );
}

/**
 * Small picture of the app in a theme. Pinned to that theme with the "light" / "dark" class, so
 * it uses the real tokens of the theme it shows (and the current accent), whatever the page uses.
 * A picture, so it is the same in both languages (dir="ltr").
 */
function ThemePreview({ theme }: { theme: Theme }) {
  return (
    <span
      aria-hidden="true"
      dir="ltr"
      className={cn(theme, "relative block h-[4.1875rem] overflow-hidden rounded-sm bg-border")}
    >
      <span className="absolute inset-y-0 end-0 start-1.5 top-1.5 flex flex-col rounded-ss-sm bg-background">
        <span className="flex h-[0.6875rem] shrink-0 items-center gap-[0.1875rem] border-b border-border ps-1.5">
          <span className="size-[0.1875rem] rounded-full bg-muted-foreground/60" />
          <span className="size-[0.1875rem] rounded-full bg-muted-foreground/60" />
          <span className="size-[0.1875rem] rounded-full bg-muted-foreground/60" />
        </span>
        <span className="flex flex-1">
          <span className="flex w-6 shrink-0 flex-col gap-1 border-e border-border ps-1 pt-1.5">
            <span className="h-[0.1875rem] w-[0.9375rem] rounded-full bg-swatch" />
            <span className="h-[0.1875rem] w-[0.9375rem] rounded-full bg-border" />
            <span className="h-[0.1875rem] w-[0.9375rem] rounded-full bg-border" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-1 ps-1.5 pt-1">
            <span className="text-sm font-bold leading-none text-foreground">Aa</span>
            <span className="h-[0.1875rem] w-[3.75rem] max-w-full rounded-full bg-border" />
            <span className="flex gap-[0.1875rem]">
              <span className="h-[0.8125rem] w-[1.375rem] rounded-[0.1875rem] bg-swatch/70" />
              <span className="h-[0.8125rem] w-[1.375rem] rounded-[0.1875rem] border border-border" />
              <span className="h-[0.8125rem] w-[1.375rem] rounded-[0.1875rem] border border-border" />
            </span>
          </span>
        </span>
      </span>
    </span>
  );
}

/** The colour itself (step 600 of the accent, as in the design), with a check when chosen. */
function Swatch({ accent, checked }: { accent: Accent; checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      data-accent={accent}
      className="flex h-[2.0625rem] w-full items-center justify-center rounded-sm bg-swatch text-overlay-foreground"
    >
      {checked ? <CheckIcon className="size-4" /> : null}
    </span>
  );
}

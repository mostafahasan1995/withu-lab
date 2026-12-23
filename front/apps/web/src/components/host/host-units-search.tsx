"use client";

import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { CloseIcon, SearchIcon } from "@/components/site/icons";
import { usePathname, useRouter } from "@/i18n/navigation";
import { HOST_SEARCH_MAX, hostPageHref, type HostPageState } from "@/lib/hosts/host-profile";

/** Waits this long after the last key before the grid follows the text. */
const DEBOUNCE_MS = 400;

/**
 * «البحث باسم العقار»: the text goes to the URL (`q`, back to page 1) and the server renders the
 * matching units. Enter searches at once; typing searches after a short pause.
 */
export function HostUnitsSearch({ state }: { state: HostPageState }) {
  const t = useTranslations("web.host.units");
  const router = useRouter();
  const pathname = usePathname();
  const [value, setValue] = useState(state.search);
  const [pending, startTransition] = useTransition();
  const timer = useRef<number | undefined>(undefined);

  const go = (text: string) => {
    window.clearTimeout(timer.current);
    const search = text.trim().slice(0, HOST_SEARCH_MAX);
    if (search === state.search) return;
    startTransition(() =>
      router.replace(hostPageHref(pathname, { ...state, search, page: 1 }), { scroll: false }),
    );
  };

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        go(value);
      }}
      className={cn(
        "relative flex h-12 w-full items-center rounded-xl border border-border bg-card transition-opacity sm:w-[22rem]",
        pending && "opacity-70",
      )}
      aria-busy={pending}
    >
      <SearchIcon
        className="pointer-events-none absolute start-4 size-4 text-muted-foreground"
        strokeWidth={1.75}
      />
      <input
        type="search"
        name="q"
        value={value}
        maxLength={HOST_SEARCH_MAX}
        onChange={(event) => {
          const text = event.target.value;
          setValue(text);
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => go(text), DEBOUNCE_MS);
        }}
        placeholder={t("search")}
        aria-label={t("search")}
        data-host-search
        className="h-full w-full rounded-xl bg-transparent ps-11 pe-10 text-sm placeholder:text-muted-foreground focus:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {value ? (
        <button
          type="button"
          onClick={() => {
            setValue("");
            go("");
          }}
          aria-label={t("clear")}
          title={t("clear")}
          className="absolute end-3 flex size-6 items-center justify-center rounded-full text-muted-foreground hover:text-primary"
        >
          <CloseIcon className="size-4" strokeWidth={1.75} />
        </button>
      ) : null}
    </form>
  );
}

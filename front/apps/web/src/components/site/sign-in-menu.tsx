"use client";

import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Link } from "@/i18n/navigation";
import { BuildingIcon, UserIcon } from "./icons";
import { routes } from "./nav";

/** The two sign-in forms, in menu order. Labels are messages under `web.nav`. */
export const signInChoices = [
  { key: "signInUser", href: routes.loginUser, Icon: UserIcon, kind: "user" },
  { key: "signInBusiness", href: routes.loginBusiness, Icon: BuildingIcon, kind: "business" },
] as const;

const itemClass =
  "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start text-sm font-bold text-foreground hover:bg-accent focus-visible:bg-accent focus-visible:outline-none";

/**
 * Header "تسجيل الدخول": a button that opens a small menu with the user and business sign-in
 * forms (menu button pattern: Enter / Space / ArrowDown open it on the first item, ArrowUp on the
 * last, arrows move, Home / End jump, Escape closes it and gives the focus back, Tab closes it).
 */
export function SignInMenu({
  className,
  buttonClassName,
}: {
  className?: string;
  /** Colours of the header links (plain or over the home photo). */
  buttonClassName?: string;
}) {
  const t = useTranslations("web.nav");
  const tc = useTranslations("common");
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const items = useRef<(HTMLAnchorElement | null)[]>([]);
  // Which item gets the focus when the menu opens (null: keep it on the button, e.g. a click).
  const [focusOnOpen, setFocusOnOpen] = useState<number | null>(null);
  const menuId = useId();
  const buttonId = useId();

  useEffect(() => {
    if (!open) return;
    if (focusOnOpen !== null) items.current[focusOnOpen]?.focus();
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open, focusOnOpen]);

  const openAt = (index: number | null) => {
    setFocusOnOpen(index);
    setOpen(true);
  };
  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };

  const onButtonKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openAt(0);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      openAt(signInChoices.length - 1);
    } else if (event.key === "Escape" && open) {
      close(true);
    }
  };

  const onMenuKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const list = items.current.filter((el): el is HTMLAnchorElement => el !== null);
    const at = list.indexOf(document.activeElement as HTMLAnchorElement);
    const move = (to: number) => {
      event.preventDefault();
      list[(to + list.length) % list.length]?.focus();
    };
    if (event.key === "ArrowDown") move(at + 1);
    else if (event.key === "ArrowUp") move(at - 1);
    else if (event.key === "Home") move(0);
    else if (event.key === "End") move(list.length - 1);
    else if (event.key === "Escape") {
      event.preventDefault();
      close(true);
    } else if (event.key === "Tab") close(false);
  };

  return (
    <div ref={root} className={cn("relative", className)} data-sign-in-menu>
      <button
        ref={button}
        id={buttonId}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => (open ? close(false) : openAt(null))}
        onKeyDown={onButtonKey}
        className={cn(
          "flex h-[2.625rem] items-center rounded-md text-sm font-bold whitespace-nowrap transition-colors duration-(--duration-fast) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          buttonClassName,
        )}
      >
        {tc("auth.signIn")}
      </button>
      {open ? (
        <div
          id={menuId}
          role="menu"
          aria-labelledby={buttonId}
          onKeyDown={onMenuKey}
          className="absolute end-0 top-full z-50 mt-2 flex w-52 flex-col gap-0.5 rounded-2xl border border-border bg-popover p-2 text-popover-foreground shadow-xl"
        >
          <p className="px-3 pt-1.5 pb-1 text-xs font-medium text-muted-foreground" aria-hidden>
            {t("signInMenu")}
          </p>
          {signInChoices.map(({ key, href, Icon, kind }, index) => (
            <Link
              key={key}
              ref={(el) => {
                items.current[index] = el;
              }}
              role="menuitem"
              tabIndex={-1}
              href={href}
              data-sign-in={kind}
              onClick={() => setOpen(false)}
              className={itemClass}
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-primary">
                <Icon className="size-4" />
              </span>
              {t(key)}
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}

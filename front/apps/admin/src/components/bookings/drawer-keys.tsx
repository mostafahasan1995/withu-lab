"use client";

import { useEffect } from "react";
import { useRouter } from "@/i18n/navigation";

/**
 * Keyboard and focus for the server-rendered booking drawer: focus moves to its close button,
 * Escape closes it, and the page behind does not scroll while it is open.
 */
export function DrawerKeys({ closeHref, focusId }: { closeHref: string; focusId: string }) {
  const router = useRouter();
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.getElementById(focusId)?.focus();
    document.body.classList.add("overflow-hidden");
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") router.push(closeHref, { scroll: false });
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.classList.remove("overflow-hidden");
      previous?.focus({ preventScroll: true });
    };
  }, [closeHref, focusId, router]);
  return null;
}

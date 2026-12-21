"use client";

import { useLocale } from "next-intl";
import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { savedUnitIdsAction } from "@/lib/account/favorites-actions";

/**
 * Which units of the page are in the signed-in user's lists (the filled hearts of the stay
 * cards), shared by every heart of the page. The ids are read once, when the first heart shows
 * (GET ordinaries/favorite-units with the user's token), so pages without cards cost no call.
 * Without the provider (or for a guest) every heart is empty and sends to the sign-in.
 */

type Favourites = {
  /** An ordinary user is signed in (a guest's heart opens the user sign-in). */
  signedIn: boolean;
  isSaved: (unitId: string) => boolean;
  setSaved: (unitId: string, saved: boolean) => void;
  /** Reads the saved ids (once per page). */
  load: () => void;
};

const noop = () => {};
const FavouritesContext = createContext<Favourites>({
  signedIn: false,
  isSaved: () => false,
  setSaved: noop,
  load: noop,
});

export const useFavourites = () => useContext(FavouritesContext);

export function FavouritesProvider({
  signedIn,
  children,
}: {
  signedIn: boolean;
  children: ReactNode;
}) {
  const locale = useLocale();
  const [saved, setSavedIds] = useState<ReadonlySet<string>>(() => new Set());
  // Hearts changed on this page before the ids arrived keep their new state.
  const touched = useRef(new Map<string, boolean>());
  const asked = useRef(false);

  const load = useCallback(() => {
    if (!signedIn || asked.current) return;
    asked.current = true;
    void savedUnitIdsAction(locale).then((result) => {
      if (!result.ok) return;
      const next = new Set(result.ids);
      for (const [id, on] of touched.current) {
        if (on) next.add(id);
        else next.delete(id);
      }
      setSavedIds(next);
    });
  }, [signedIn, locale]);

  const setSaved = useCallback((unitId: string, on: boolean) => {
    touched.current.set(unitId, on);
    setSavedIds((current) => {
      if (current.has(unitId) === on) return current;
      const next = new Set(current);
      if (on) next.add(unitId);
      else next.delete(unitId);
      return next;
    });
  }, []);

  const value = useMemo<Favourites>(
    () => ({ signedIn, isSaved: (id) => saved.has(id), setSaved, load }),
    [signedIn, saved, setSaved, load],
  );
  return <FavouritesContext.Provider value={value}>{children}</FavouritesContext.Provider>;
}

"use client";

import { useLocale } from "next-intl";
import { useEffect, useRef } from "react";
import { recordViewAction } from "@/lib/account/favorites-actions";

/**
 * Stores «شوهدت مؤخراً» (design A08) once the stay page is on a signed-in user's screen. Not in
 * the page's server render: links to stays are prefetched, which renders the page unseen.
 */
export function RecordView({ unitId }: { unitId: string }) {
  const locale = useLocale();
  const sent = useRef<string | null>(null);
  useEffect(() => {
    if (sent.current === unitId) return;
    sent.current = unitId;
    void recordViewAction(locale, unitId);
  }, [locale, unitId]);
  return null;
}

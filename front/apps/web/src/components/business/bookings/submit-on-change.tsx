"use client";

import { useEffect, useRef } from "react";

/**
 * Sends the surrounding form when the control matched by `selector` changes (the sort list).
 * Without JavaScript the form's own submit button does it.
 */
export function SubmitOnChange({ selector }: { selector: string }) {
  const marker = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const form = marker.current?.closest("form");
    const control = form?.querySelector(selector);
    if (!form || !control) return;
    const submit = () => form.requestSubmit();
    control.addEventListener("change", submit);
    return () => control.removeEventListener("change", submit);
  }, [selector]);
  return <span ref={marker} hidden />;
}

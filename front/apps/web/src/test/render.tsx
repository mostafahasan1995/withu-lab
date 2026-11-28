import { sharedMessages, type Locale } from "@withu/i18n";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ar from "../../messages/ar.json";
import en from "../../messages/en.json";

const appMessages = { ar, en };

/**
 * Server-renders a component with the app's real messages; returns the HTML.
 * A missing message throws, so a typo in a key fails the test.
 */
export function render(ui: ReactNode, locale: Locale = "ar"): string {
  return renderToStaticMarkup(
    <NextIntlClientProvider
      locale={locale}
      messages={{ ...sharedMessages[locale], ...appMessages[locale] }}
      timeZone="Asia/Riyadh"
      onError={(error) => {
        throw error;
      }}
    >
      {ui}
    </NextIntlClientProvider>,
  );
}

/** Number of times `needle` occurs in `html`. */
export const countOf = (html: string, needle: string) => html.split(needle).length - 1;

/** The opening tag of the first <a> whose href is exactly `href`. */
export function linkTag(html: string, href: string): string {
  const match = new RegExp(`<a[^>]*href="${href.replace(/[/?]/g, "\\$&")}"[^>]*>`).exec(html);
  return match ? match[0] : "";
}

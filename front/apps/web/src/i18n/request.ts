import { defaultLocale, isLocale, sharedMessages } from "@withu/i18n";
import { getRequestConfig } from "next-intl/server";
import ar from "../../messages/ar.json";
import en from "../../messages/en.json";

const appMessages = { ar, en };

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = isLocale(requested) ? requested : defaultLocale;
  return {
    locale,
    messages: { ...sharedMessages[locale], ...appMessages[locale] },
  };
});

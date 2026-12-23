import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { BizChatScreen } from "@/components/business/chat/chat-screen";
import { getBizChats } from "@/lib/business/chat";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.chat" });
  return { title: t("title"), robots: { index: false } };
}

/**
 * "المحادثات" (design A17): the business conversations list with no thread open. Reads use the
 * signed-in owner's token, so only this owner's own chats are shown.
 */
export default async function BusinessChatPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const sp = await searchParams;
  const search = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  const result = await getBizChats(locale, search || undefined);

  return (
    <BizChatScreen
      chats={result.state === "ok" ? result.chats : []}
      activeId={null}
      thread={null}
      search={search}
      locale={locale}
    />
  );
}

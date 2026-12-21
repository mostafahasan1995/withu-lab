import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { BizChatScreen } from "@/components/business/chat/chat-screen";
import { getBizChat, getBizChats } from "@/lib/business/chat";

type Props = {
  params: Promise<{ locale: string; chatId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.chat" });
  return { title: t("title"), robots: { index: false } };
}

/**
 * "المحادثات" (design A17): the list plus the open conversation. Opening it marks its messages read
 * (backend `GET business/chats/:id`). Another owner's chat is "not found". The owner's own token is
 * used throughout.
 */
export default async function BusinessChatThreadPage({ params, searchParams }: Props) {
  const { locale, chatId } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const sp = await searchParams;
  const search = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  const [chats, thread] = await Promise.all([
    getBizChats(locale, search || undefined),
    getBizChat(locale, chatId),
  ]);

  return (
    <BizChatScreen
      chats={chats.state === "ok" ? chats.chats : []}
      activeId={chatId}
      thread={thread}
      search={search}
      locale={locale}
    />
  );
}

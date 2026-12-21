import { getTranslations } from "next-intl/server";
import { ListHeader } from "@/components/business/customers/list-parts";
import { ChatIcon } from "@/components/account/account-icons";
import type { ChatSummary, ThreadResult } from "@/lib/account/chat";
import { ChatList } from "./chat-list";
import { ChatThread } from "./chat-thread";

/**
 * The conversations screen (design A09): the page header and the two-pane layout — the list (right)
 * and the active thread (left). With no chat open, or when a chat is gone, the thread pane shows a
 * short placeholder.
 */
export async function ChatScreen({
  chats,
  activeId,
  thread,
  search,
  locale,
}: {
  chats: ChatSummary[];
  activeId: string | null;
  thread: ThreadResult | null;
  search: string;
  locale: string;
}) {
  const t = await getTranslations("web.userDashboard.chat");

  return (
    <div className="flex flex-col gap-4">
      <ListHeader title={t("title")} crumbs={[{ label: t("title") }]} />
      <div className="grid h-[calc(100dvh-13rem)] min-h-[30rem] gap-4 lg:grid-cols-[22rem_1fr]">
        <ChatList chats={chats} activeId={activeId} search={search} locale={locale} />
        {thread && thread.state === "ok" ? (
          <ChatThread thread={thread.thread} />
        ) : (
          <div
            data-pane="thread-empty"
            className="flex min-h-0 flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-card p-8 text-center"
          >
            <span className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <ChatIcon className="size-7" />
            </span>
            <p className="text-base font-bold text-foreground">
              {thread?.state === "not_found" ? t("notFound.title") : t("placeholder.title")}
            </p>
            <p className="max-w-xs text-sm text-muted-foreground">
              {thread?.state === "not_found"
                ? t("notFound.body")
                : thread?.state === "error"
                  ? t("error")
                  : t("placeholder.body")}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

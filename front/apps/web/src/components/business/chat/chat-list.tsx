import { cn } from "@withu/ui";
import Form from "next/form";
import { getTranslations } from "next-intl/server";
import { SearchIcon } from "@/components/business/icons";
import { ChatAvatar } from "@/components/account/chat/chat-avatar";
import { ChatTime } from "@/components/account/chat/chat-time";
import { Link } from "@/i18n/navigation";
import type { ChatSummary } from "@/lib/business/chat";
import { bizChatHref } from "@/lib/business/routes";

/**
 * The business conversations list (design A17, right pane): title with the count, a search box and a
 * row per chat (avatar, guest name, last-message preview, time and the unread badge). A click opens
 * the thread; the active chat is highlighted. Server-rendered Links, so it works without JavaScript.
 */
export async function BizChatList({
  chats,
  activeId,
  search,
  locale,
}: {
  chats: ChatSummary[];
  activeId: string | null;
  search: string;
  locale: string;
}) {
  const t = await getTranslations("web.business.chat");

  return (
    <aside
      data-pane="chats"
      className="flex min-h-0 flex-col rounded-2xl border border-border bg-card"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h2 className="text-base font-bold text-foreground">{t("title")}</h2>
        {chats.length > 0 ? (
          <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-bold text-primary">
            {chats.length}
          </span>
        ) : null}
      </div>
      <div className="border-b border-border p-3">
        <Form
          action={`/${locale}/business/chat`}
          role="search"
          className="relative flex items-center"
        >
          <label htmlFor="biz-chat-search" className="sr-only">
            {t("searchLabel")}
          </label>
          <SearchIcon className="pointer-events-none absolute start-3 size-4 text-muted-foreground" />
          <input
            id="biz-chat-search"
            type="search"
            name="q"
            defaultValue={search}
            maxLength={100}
            placeholder={t("searchPlaceholder")}
            className="h-10 w-full rounded-lg border border-border bg-background pe-3 ps-9 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </Form>
      </div>

      {chats.length === 0 ? (
        <p
          data-testid="chats-empty"
          className="px-4 py-10 text-center text-sm text-muted-foreground"
        >
          {search ? t("empty.filtered") : t("empty.body")}
        </p>
      ) : (
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {chats.map((chat) => {
            const active = chat.id === activeId;
            return (
              <li key={chat.id}>
                <Link
                  href={bizChatHref(chat.id)}
                  data-chat-row={chat.id}
                  aria-current={active ? "true" : undefined}
                  className={cn(
                    "flex items-center gap-3 border-b border-border px-4 py-3 transition-colors hover:bg-accent",
                    active && "bg-primary/[0.06]",
                  )}
                >
                  <ChatAvatar name={chat.name} src={chat.avatar} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-bold text-foreground">
                        {chat.name ?? t("unknownParty")}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        <ChatTime value={chat.time} mode="list" />
                      </span>
                    </span>
                    <span className="mt-0.5 flex items-center justify-between gap-2">
                      <span className="truncate text-xs text-muted-foreground">
                        {chat.preview ?? (chat.hasMedia ? t("mediaPreview") : "")}
                      </span>
                      {chat.unread > 0 ? (
                        <span
                          data-unread-badge
                          className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-[0.625rem] font-bold text-primary-foreground"
                        >
                          {chat.unread}
                        </span>
                      ) : null}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}

"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import {
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import type { IconProps } from "@/components/business/icons";
import { ChatAvatar } from "@/components/account/chat/chat-avatar";
import { ChatTime } from "@/components/account/chat/chat-time";
import { useRouter } from "@/i18n/navigation";
import { deleteBizChatAction, sendBizMessageAction } from "@/lib/business/chat-actions";
import {
  MESSAGE_IMAGE_ACCEPT,
  MESSAGE_MAX,
  MESSAGE_MAX_BYTES,
  MESSAGE_IMAGE_TYPES,
  type SendState,
} from "@/lib/account/chat-compose";
import type { ChatMessage, ChatThread as Thread, ChatUnitCard } from "@/lib/business/chat";
import { businessRoutes } from "@/lib/business/routes";

/* ---------- icons ---------- */

function TrashIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M4 7h16M10 11v6M14 11v6M5 7l1 13a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-13M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3" />
    </svg>
  );
}
function PaperclipIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M20 11.5 12.5 19a4.5 4.5 0 0 1-6.4-6.4l8-8a3 3 0 0 1 4.3 4.3l-8 8a1.5 1.5 0 0 1-2.1-2.1l7.3-7.3" />
    </svg>
  );
}
function SendIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M4.5 12 20 4l-4.5 16-4-7z M8 12l12-8" />
    </svg>
  );
}
function CheckDoubleIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="m2 12.5 3.5 3.5 7-8M11 16l1 .5 8-9" />
    </svg>
  );
}
function XIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

/* ---------- date range of the unit card ---------- */

function formatRange(from: string | null, to: string | null, locale: string): string {
  const fmt = (iso: string | null, opts: Intl.DateTimeFormatOptions) => {
    if (!iso) return "";
    const ms = Date.parse(iso);
    return Number.isNaN(ms)
      ? ""
      : new Intl.DateTimeFormat(locale, { timeZone: "Asia/Riyadh", ...opts }).format(new Date(ms));
  };
  const f = fmt(from, { day: "numeric" });
  const t = fmt(to, { day: "numeric", month: "long" });
  if (f && t) return `${f} - ${t}`;
  return t || f;
}

/* ---------- unit / price card ---------- */

function UnitCard({ unit }: { unit: ChatUnitCard }) {
  const t = useTranslations("web.business.chat");
  const locale = useLocale();
  const range = formatRange(unit.from, unit.to, locale);
  return (
    <div
      data-unit-card
      className="flex w-full max-w-md items-center justify-between gap-4 rounded-xl border border-border bg-background p-3"
    >
      {unit.total !== null ? (
        <div className="shrink-0 text-start">
          <p className="text-[0.625rem] text-muted-foreground">{t("price")}</p>
          <p className="text-sm font-bold text-foreground">
            {new Intl.NumberFormat(locale).format(unit.total)} {t("currency")}
          </p>
        </div>
      ) : null}
      <div className="flex min-w-0 items-center gap-3">
        <div className="min-w-0 text-end">
          <p className="truncate text-sm font-bold text-foreground">{unit.title ?? ""}</p>
          {range ? <p className="text-xs text-muted-foreground">{range}</p> : null}
        </div>
        {unit.image ? (
          // eslint-disable-next-line @next/next/no-img-element -- same-origin /media proxy
          <img src={unit.image} alt="" className="size-12 shrink-0 rounded-lg object-cover" />
        ) : null}
      </div>
    </div>
  );
}

/* ---------- one message ---------- */

function MessageRow({ message }: { message: ChatMessage }) {
  const t = useTranslations("web.business.chat");
  const { mine } = message;
  const hasBubble = message.text !== null || message.image !== null;
  return (
    <div
      data-message={message.id}
      className={cn("flex flex-col gap-1", mine ? "items-end" : "items-start")}
    >
      {message.unit ? <UnitCard unit={message.unit} /> : null}
      {hasBubble ? (
        <div
          className={cn(
            "max-w-[min(85%,28rem)] overflow-hidden rounded-2xl text-sm",
            mine ? "bg-primary/10 text-foreground" : "bg-muted text-foreground",
          )}
        >
          {message.image ? (
            // eslint-disable-next-line @next/next/no-img-element -- same-origin /media proxy
            <img src={message.image} alt="" className="max-h-72 w-full object-cover" />
          ) : null}
          {message.text ? (
            <p className="whitespace-pre-wrap break-words px-3.5 py-2">{message.text}</p>
          ) : null}
        </div>
      ) : null}
      <div className="flex items-center gap-1 px-1 text-[0.625rem] text-muted-foreground">
        <ChatTime value={message.createdAt} mode="clock" />
        {mine && message.read ? (
          <span className="flex items-center gap-0.5 text-primary">
            <CheckDoubleIcon className="size-3.5" />
            {t("read")}
          </span>
        ) : null}
      </div>
    </div>
  );
}

/* ---------- realtime ---------- */

const CHAT_EVENT_NAMES = [
  "App\\Events\\Common\\RealTime\\MessageSent",
  "App\\Events\\Common\\RealTime\\MessageRead",
];

/** Refreshes the thread when the backend pushes an event for this conversation (best effort). */
function ChatRealtime({ chatId }: { chatId: string }) {
  const router = useRouter();
  useEffect(() => {
    let source: EventSource | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        router.refresh();
      }, 300);
    };
    try {
      source = new EventSource(
        `/api/business/realtime?channels=${encodeURIComponent(`private-conversation.${chatId}`)}`,
      );
      source.onmessage = refresh;
      for (const name of CHAT_EVENT_NAMES) source.addEventListener(name, refresh);
      source.onerror = () => source?.close();
    } catch {
      /* realtime is optional */
    }
    return () => {
      if (timer) clearTimeout(timer);
      source?.close();
    };
  }, [chatId, router]);
  return null;
}

/* ---------- delete ---------- */

function DeleteChatButton({ chatId }: { chatId: string }) {
  const t = useTranslations("web.business.chat.delete");
  const locale = useLocale();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const el = dialog.current;
    if (open && el && !el.open) el.showModal();
    if (!open && el?.open) el.close();
  }, [open]);

  const confirm = () =>
    start(async () => {
      setFailed(false);
      const result = await deleteBizChatAction(locale, chatId);
      if (result.ok) {
        setOpen(false);
        router.push(businessRoutes.chat);
        router.refresh();
      } else {
        setFailed(true);
      }
    });

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("open")}
        data-action="delete-chat"
        className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border text-destructive hover:bg-destructive/10"
      >
        <TrashIcon className="size-4" />
      </button>
      {open ? (
        <dialog
          ref={dialog}
          aria-labelledby={titleId}
          data-confirm="delete-chat"
          onClose={() => setOpen(false)}
          className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-xl backdrop:bg-scrim/40"
        >
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label={t("dismiss")}
            className="absolute end-4 top-4 flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent"
          >
            <XIcon className="size-4" />
          </button>
          <div className="flex flex-col items-center gap-3 text-center">
            <span className="flex size-12 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
              <TrashIcon className="size-6" />
            </span>
            <h2 id={titleId} className="text-lg font-bold text-foreground">
              {t("title")}
            </h2>
            <p className="text-sm text-muted-foreground">{t("body")}</p>
            {failed ? (
              <p role="alert" className="text-sm font-medium text-destructive">
                {t("failed")}
              </p>
            ) : null}
          </div>
          <div className="mt-6 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={confirm}
              disabled={pending}
              aria-busy={pending}
              data-confirm-button="delete-chat"
              className="h-11 rounded-lg bg-destructive text-sm font-bold text-destructive-foreground hover:bg-destructive/90 disabled:opacity-60"
            >
              {pending ? t("working") : t("confirm")}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="h-11 rounded-lg border border-border text-sm font-bold text-foreground hover:bg-accent"
            >
              {t("dismiss")}
            </button>
          </div>
        </dialog>
      ) : null}
    </>
  );
}

/* ---------- composer ---------- */

const EMPTY_SEND: SendState = { ok: false, seq: 0 };

function ChatComposer({ chatId }: { chatId: string }) {
  const t = useTranslations("web.business.chat");
  const locale = useLocale();
  const router = useRouter();
  const [state, action, pending] = useActionState(sendBizMessageAction, EMPTY_SEND);
  const form = useRef<HTMLFormElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);
  const lastSeq = useRef(0);

  useEffect(() => {
    if (state.ok && state.seq !== lastSeq.current) {
      lastSeq.current = state.seq;
      setText("");
      setFile(null);
      form.current?.reset();
      router.refresh();
    }
  }, [state, router]);

  const pickFile = (chosen: File | null) => {
    setClientError(null);
    if (!chosen) {
      setFile(null);
      return;
    }
    if (!(MESSAGE_IMAGE_TYPES as readonly string[]).includes(chosen.type)) {
      setClientError(t("errors.type"));
      if (fileInput.current) fileInput.current.value = "";
      return;
    }
    if (chosen.size > MESSAGE_MAX_BYTES) {
      setClientError(t("errors.tooBig"));
      if (fileInput.current) fileInput.current.value = "";
      return;
    }
    setFile(chosen);
  };

  const errorText =
    clientError ??
    (!state.ok && state.error && state.seq !== 0
      ? state.error === "type"
        ? t("errors.type")
        : state.error === "too_big"
          ? t("errors.tooBig")
          : state.error === "session"
            ? t("errors.session")
            : state.error === "empty"
              ? null
              : t("errors.backend")
      : null);

  const canSend = (text.trim().length > 0 || file !== null) && !pending;

  return (
    <form ref={form} action={action} className="border-t border-border p-3" data-composer={chatId}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="chat_id" value={chatId} />
      {file ? (
        <div className="mb-2 flex items-center gap-2 rounded-lg bg-muted px-3 py-1.5 text-xs text-foreground">
          <PaperclipIcon className="size-3.5" />
          <span className="min-w-0 flex-1 truncate">{file.name}</span>
          <button
            type="button"
            onClick={() => {
              setFile(null);
              if (fileInput.current) fileInput.current.value = "";
            }}
            aria-label={t("removeFile")}
            className="text-muted-foreground hover:text-destructive"
          >
            <XIcon className="size-3.5" />
          </button>
        </div>
      ) : null}
      {errorText ? (
        <p role="alert" className="mb-2 text-xs font-medium text-destructive">
          {errorText}
        </p>
      ) : null}
      <div className="flex items-center gap-2">
        <div className="relative flex flex-1 items-center">
          <input
            name="message"
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={MESSAGE_MAX}
            placeholder={t("composerPlaceholder")}
            autoComplete="off"
            className="h-11 w-full rounded-lg border border-border bg-background pe-11 ps-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <label
            className="absolute end-2 flex size-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-accent"
            aria-label={t("attach")}
          >
            <PaperclipIcon className="size-5" />
            <input
              ref={fileInput}
              type="file"
              name="media"
              accept={MESSAGE_IMAGE_ACCEPT}
              onChange={(event) => pickFile(event.target.files?.[0] ?? null)}
              className="sr-only"
            />
          </label>
        </div>
        <button
          type="submit"
          disabled={!canSend}
          aria-label={t("send")}
          data-action="send"
          className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >
          <SendIcon className="size-5 rtl:-scale-x-100" />
        </button>
      </div>
    </form>
  );
}

/* ---------- thread ---------- */

function Messages({ messages, emptyText }: { messages: ChatMessage[]; emptyText: string }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);
  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4" data-messages>
      {messages.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        messages.map((message) => <MessageRow key={message.id} message={message} />)
      )}
      <div ref={end} />
    </div>
  );
}

export function BizChatThread({ thread }: { thread: Thread }): ReactNode {
  const t = useTranslations("web.business.chat");
  return (
    <section
      data-pane="thread"
      data-chat={thread.id}
      className="flex min-h-0 flex-col rounded-2xl border border-border bg-card"
    >
      <ChatRealtime chatId={thread.id} />
      <header className="flex items-center gap-3 border-b border-border px-4 py-3">
        <ChatAvatar name={thread.name} src={thread.avatar} size="lg" />
        <div className="min-w-0 flex-1 text-start">
          <p className="truncate text-sm font-bold text-foreground">
            {thread.name ?? t("unknownParty")}
          </p>
        </div>
        <DeleteChatButton chatId={thread.id} />
      </header>
      <Messages messages={thread.messages} emptyText={t("threadEmpty")} />
      <ChatComposer chatId={thread.id} />
    </section>
  );
}

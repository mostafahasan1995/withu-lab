"use client";

import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import {
  type ClipboardEvent,
  type KeyboardEvent,
  type ReactNode,
  useActionState,
  useEffect,
  useRef,
  useState,
} from "react";
import { ChevronDownIcon, LockIcon, ShieldCheckIcon } from "@/components/site/icons";
import { businessAuthAction, type BusinessAuthState } from "@/lib/business-auth-actions";
import { clock, CODE_LENGTH, CODE_TTL_SECONDS, displayPhone } from "@/lib/business-auth";
import { phoneDigits } from "@/lib/saudi-phone";

type Props = { locale: string; next?: string };

const channelButton =
  "flex h-[3.375rem] items-center justify-center rounded-xl border border-border bg-card px-3 text-sm font-bold transition-colors duration-(--duration-fast) hover:border-border-strong hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60 sm:text-base";

/** Arabic-Indic digits as 0-9, then digits only. */
const digitsOf = (raw: string) =>
  raw.replace(/[٠-٩۰-۹]/g, (d) => String((d.charCodeAt(0) & 0xf) % 10)).replace(/\D/g, "");

/**
 * The business flow's form (design B03): the phone with two buttons (code by WhatsApp or SMS),
 * then the code step: where the code went (with «تعديل» back to the phone), 4 boxes that send
 * the code once full, the countdown (a resend once it runs out) and the do-not-share note.
 */
export function BusinessAuthForm({ locale, next }: Props) {
  const t = useTranslations("web.businessAuth");
  const [state, formAction, pending] = useActionState<BusinessAuthState, FormData>(
    businessAuthAction,
    {},
  );

  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      {next ? <input type="hidden" name="next" value={next} /> : null}
    </>
  );
  const errorText = state.error ? (
    <p role="alert" className="mt-3 text-sm text-destructive" data-auth-error={state.error}>
      {t(`errors.${state.error}`)}
    </p>
  ) : null;

  if (state.step === "code" && state.phone) {
    return (
      <CodeStep
        key={state.sentAt}
        state={state}
        pending={pending}
        formAction={formAction}
        hidden={hidden}
        error={errorText}
      />
    );
  }

  return (
    <PhoneStep
      key={state.seq ?? 0}
      state={state}
      pending={pending}
      formAction={formAction}
      hidden={hidden}
      error={errorText}
    />
  );
}

type StepProps = {
  state: BusinessAuthState;
  pending: boolean;
  formAction: (form: FormData) => void;
  /** The locale / next fields. */
  hidden: ReactNode;
  /** The step's error line. */
  error: ReactNode;
};

function PhoneStep({ state, pending, formAction, hidden, error }: StepProps) {
  const t = useTranslations("web.businessAuth");
  const [phone, setPhone] = useState(state.typed ?? "");
  const phoneError = state.error === "phoneRequired" || state.error === "phoneInvalid";

  return (
    <form
      action={formAction}
      noValidate
      className="mx-auto mt-12 w-full max-w-[29.25rem] lg:mt-[4.375rem]"
      data-step="phone"
    >
      {hidden}
      <input type="hidden" name="intent" value="send" />
      <label htmlFor="business-phone" className="block text-sm font-bold text-foreground">
        {t("phone")}
      </label>
      <div
        dir="ltr"
        className={cn(
          "mt-3 flex h-[3.625rem] overflow-hidden rounded-xl border bg-card focus-within:ring-2 focus-within:ring-ring",
          phoneError ? "border-destructive" : "border-border",
        )}
      >
        <div className="relative flex shrink-0 items-center gap-2 border-e border-border bg-muted/50 ps-3.5 pe-2.5">
          <span
            aria-hidden="true"
            className="flex h-3 w-[1.125rem] items-center justify-center rounded-[0.125rem] bg-success"
          >
            <span className="h-px w-2.5 bg-success-foreground" />
          </span>
          <select
            name="country"
            aria-label={t("countryCode")}
            defaultValue="966"
            className="h-full cursor-pointer appearance-none bg-transparent pe-5 text-sm font-bold text-foreground focus:outline-none"
          >
            <option value="966">+966</option>
          </select>
          <ChevronDownIcon
            aria-hidden="true"
            className="pointer-events-none absolute end-2.5 size-3.5 text-muted-foreground"
          />
        </div>
        <input
          id="business-phone"
          name="phone"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          required
          value={phone}
          onChange={(e) => setPhone(phoneDigits(e.currentTarget.value))}
          placeholder="5XXXXXXXX"
          aria-invalid={phoneError || undefined}
          aria-describedby={state.error ? "business-auth-error" : undefined}
          className="min-w-0 flex-1 bg-transparent px-4 text-base text-foreground placeholder:text-muted-foreground focus:outline-none"
        />
      </div>
      <div id="business-auth-error">{error}</div>
      <div className="mt-7 grid grid-cols-2 gap-3">
        <button
          type="submit"
          name="channel"
          value="whatsapp"
          disabled={pending}
          data-send="whatsapp"
          className={cn(channelButton, "text-primary")}
        >
          {t("sendWhatsapp")}
        </button>
        <button
          type="submit"
          name="channel"
          value="sms"
          disabled={pending}
          data-send="sms"
          className={cn(channelButton, "text-muted-foreground")}
        >
          {t("sendSms")}
        </button>
      </div>
      <p className="mt-6 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <ShieldCheckIcon className="size-4 shrink-0 text-primary" strokeWidth={1.75} />
        {t("providersOnly")}
      </p>
    </form>
  );
}

function CodeStep({ state, pending, formAction, hidden, error }: StepProps) {
  const t = useTranslations("web.businessAuth");
  const formRef = useRef<HTMLFormElement>(null);
  const verifyRef = useRef<HTMLButtonElement>(null);
  const channel = state.channel ?? "sms";
  const codeError = state.error === "codeRequired" || state.error === "codeWrong";

  return (
    <form
      ref={formRef}
      action={formAction}
      noValidate
      className="mx-auto mt-12 w-full max-w-[24.25rem] lg:mt-[4.375rem]"
      data-step="code"
      data-channel={channel}
    >
      {hidden}
      {/* First submit button of the form: Enter in a box verifies. */}
      <button
        ref={verifyRef}
        type="submit"
        name="intent"
        value="verify"
        disabled={pending}
        className="sr-only focus:not-sr-only focus:mb-3 focus:block focus:w-full focus:rounded-xl focus:bg-primary focus:py-3 focus:text-sm focus:font-bold focus:text-primary-foreground"
      >
        {t("verify")}
      </button>
      <input type="hidden" name="typed" value={state.typed ?? ""} />
      <input type="hidden" name="phone" value={state.phone ?? ""} />
      <input type="hidden" name="sentTo" value={state.sentTo ?? ""} />
      <input type="hidden" name="channel" value={channel} />

      <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-muted/40 px-4 py-3.5">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">
            {t.rich("sentTo", {
              channel: () => (
                <strong className="font-bold text-primary" data-sent-channel={channel}>
                  {t(channel === "whatsapp" ? "channelWhatsapp" : "channelSms")}
                </strong>
              ),
            })}
          </p>
          <p className="mt-1 text-sm font-bold text-foreground">
            <bdi dir="ltr" data-sent-to>
              {displayPhone(state.sentTo ?? state.phone ?? "")}
            </bdi>
          </p>
        </div>
        <button
          type="submit"
          name="intent"
          value="edit"
          disabled={pending}
          data-auth-edit
          className="shrink-0 rounded-lg bg-card px-3.5 py-1.5 text-xs font-bold text-primary shadow-sm transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {t("edit")}
        </button>
      </div>

      <fieldset className="mt-7" disabled={pending}>
        <legend className="text-sm font-bold text-foreground">{t("code")}</legend>
        <CodeBoxes
          key={state.seq}
          invalid={codeError}
          onComplete={() => formRef.current?.requestSubmit(verifyRef.current)}
        />
      </fieldset>
      {error}

      <Countdown pending={pending} />

      <p className="mt-6 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <LockIcon className="size-4 shrink-0 text-primary/70" strokeWidth={1.75} />
        {t("dontShare")}
      </p>
    </form>
  );
}

/** 4 boxes, one digit each (left to right in both languages, like the design); paste fills all. */
function CodeBoxes({ invalid, onComplete }: { invalid: boolean; onComplete: () => void }) {
  const t = useTranslations("web.businessAuth");
  const [digits, setDigits] = useState<string[]>(() => Array(CODE_LENGTH).fill(""));
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    boxes.current[0]?.focus();
  }, []);

  const fill = (from: number, typed: string) => {
    const incoming = digitsOf(typed);
    if (!incoming) return;
    const next = [...digits];
    let at = from;
    for (const d of incoming) {
      if (at >= CODE_LENGTH) break;
      next[at] = d;
      at += 1;
    }
    setDigits(next);
    boxes.current[Math.min(at, CODE_LENGTH - 1)]?.focus();
    if (next.every(Boolean)) onComplete();
  };

  const onKeyDown = (index: number) => (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      e.preventDefault();
      const next = [...digits];
      next[index - 1] = "";
      setDigits(next);
      boxes.current[index - 1]?.focus();
    } else if (e.key === "ArrowLeft" && index > 0) {
      boxes.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < CODE_LENGTH - 1) {
      boxes.current[index + 1]?.focus();
    }
  };

  const onPaste = (index: number) => (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    fill(index, e.clipboardData.getData("text"));
  };

  return (
    <div dir="ltr" className="mt-3 grid grid-cols-4 gap-3" data-code-boxes>
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(el) => {
            boxes.current[index] = el;
          }}
          name={`code_${index + 1}`}
          value={digit}
          inputMode="numeric"
          autoComplete={index === 0 ? "one-time-code" : "off"}
          maxLength={CODE_LENGTH}
          aria-label={t("digit", { n: index + 1 })}
          aria-invalid={invalid || undefined}
          onChange={(e) => {
            const value = e.currentTarget.value;
            if (value === "") {
              const next = [...digits];
              next[index] = "";
              setDigits(next);
            } else {
              // The new character is the one that is not the old digit.
              fill(index, digit && value.length > 1 ? value.replace(digit, "") : value);
            }
          }}
          onKeyDown={onKeyDown(index)}
          onPaste={onPaste(index)}
          onFocus={(e) => e.currentTarget.select()}
          className={cn(
            "h-[4.25rem] w-full rounded-xl border bg-card text-center text-2xl font-bold text-foreground transition-colors focus:border-primary focus:ring-4 focus:ring-primary/15 focus:outline-none",
            invalid ? "border-destructive" : "border-border",
          )}
        />
      ))}
    </div>
  );
}

/** «ينتهي خلال 02:49»; at 0 the code is gone, so it offers to send a new one. */
function Countdown({ pending }: { pending: boolean }) {
  const t = useTranslations("web.businessAuth");
  const [left, setLeft] = useState(CODE_TTL_SECONDS);

  useEffect(() => {
    const end = Date.now() + CODE_TTL_SECONDS * 1000;
    const timer = window.setInterval(() => {
      const seconds = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(seconds);
      if (seconds === 0) window.clearInterval(timer);
    }, 250);
    return () => window.clearInterval(timer);
  }, []);

  if (left > 0) {
    return (
      <p className="mt-6 text-center text-sm font-bold text-primary" data-countdown={left}>
        {t("expiresIn", { time: clock(left) })}
      </p>
    );
  }
  return (
    <div className="mt-6 flex flex-col items-center gap-2" data-countdown="0">
      <p className="text-sm text-muted-foreground">{t("expired")}</p>
      <button
        type="submit"
        name="intent"
        value="resend"
        disabled={pending}
        data-auth-resend
        className="rounded-lg px-3 py-1.5 text-sm font-bold text-primary transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60"
      >
        {t("resend")}
      </button>
    </div>
  );
}

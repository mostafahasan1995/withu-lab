"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { TrashIcon } from "@/components/business/contracts/contract-icons";
import { PlusIcon } from "@/components/business/icons";
import { Link, useRouter } from "@/i18n/navigation";
import {
  FILE_ACCEPT,
  FILES_PER_SAVE,
  fileProblem,
  ruleErrors,
  RULE_KINDS,
  type HrFile,
  type RuleDraft,
  type RuleField,
  type RuleKind,
} from "@/lib/business/hr-settings";
import {
  saveHrSettingsAction,
  type SaveHrSettingsResult,
} from "@/lib/business/hr-settings-actions";
import { hrRoutes } from "@/lib/business/routes";
import { ClockIcon, FileIcon, FolderIcon, LateIcon, UploadFileIcon } from "./hr-icons";

const addButton =
  "inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const trashButton =
  "flex size-9 shrink-0 items-center justify-center rounded-md text-destructive hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

type Props = { rules: Record<RuleKind, RuleDraft[]>; files: HrFile[] };

type Failure =
  Extract<SaveHrSettingsResult, { ok: false }> | { ok: false; error: "pick"; problem: string };

/** A file picked on this page, not saved yet. */
type NewFile = { key: string; file: File; src: string | null };

/**
 * The HR settings form (design hr-settings): overtime ("ساعات الإضافة") and delay ("ساعات التأخير")
 * ranges, and the settings files. Everything is kept here until "حفظ" sends it (a server
 * action); "إلغاء" draws the saved settings again.
 */
export function HrSettingsForm({ rules: savedRules, files: savedFiles }: Props) {
  const t = useTranslations("web.business.hr.settings");
  const locale = useLocale();
  const router = useRouter();
  const [rules, setRules] = useState(savedRules);
  const [removed, setRemoved] = useState<string[]>([]);
  const [added, setAdded] = useState<NewFile[]>([]);
  const [tried, setTried] = useState(false);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const seq = useRef(0);
  const errors = useMemo(() => (tried ? ruleErrors(rules) : {}), [tried, rules]);

  // Previews of the new image files: revoked when one is removed or the page goes.
  const previews = useRef<NewFile[]>([]);
  useEffect(() => {
    previews.current = added;
  }, [added]);
  useEffect(
    () => () => {
      for (const f of previews.current) if (f.src) URL.revokeObjectURL(f.src);
    },
    [],
  );

  const newKey = () => {
    seq.current += 1;
    return `new-${seq.current}`;
  };
  const addRule = (kind: RuleKind) =>
    setRules((r) => ({
      ...r,
      [kind]: [...r[kind], { key: newKey(), from: "", to: "", percent: "" }],
    }));
  const removeRule = (kind: RuleKind, key: string) =>
    setRules((r) => ({ ...r, [kind]: r[kind].filter((rule) => rule.key !== key) }));
  const setRule = (kind: RuleKind, key: string, field: RuleField, value: string) =>
    setRules((r) => ({
      ...r,
      [kind]: r[kind].map((rule) => (rule.key === key ? { ...rule, [field]: value } : rule)),
    }));

  function pick(list: FileList | File[] | null) {
    const picked = Array.from(list ?? []);
    if (picked.length === 0) return;
    const bad = picked.map(fileProblem).find((p) => p !== null);
    if (bad) {
      setFailure({ ok: false, error: "pick", problem: bad });
      return;
    }
    if (added.length + picked.length > FILES_PER_SAVE) {
      setFailure({ ok: false, error: "pick", problem: "file_count" });
      return;
    }
    setFailure(null);
    setAdded((a) => [
      ...a,
      ...picked.map((file) => ({
        key: newKey(),
        file,
        src: file.type.startsWith("image/") ? URL.createObjectURL(file) : null,
      })),
    ]);
  }

  async function save() {
    setTried(true);
    if (Object.keys(ruleErrors(rules)).length > 0) {
      setFailure({ ok: false, error: "invalid" });
      return;
    }
    setSending(true);
    setFailure(null);
    const form = new FormData();
    form.set("locale", locale);
    form.set("rules", JSON.stringify(rules));
    form.set("removed", removed.join(","));
    for (const f of added) form.append("files", f.file, f.file.name);
    try {
      const result = await saveHrSettingsAction(form);
      if (result.ok) {
        for (const f of added) if (f.src) URL.revokeObjectURL(f.src);
        setAdded([]);
        setRemoved([]);
        setTried(false);
        router.push(result.href, { scroll: false });
        router.refresh();
        return;
      }
      setFailure(result);
    } catch {
      setFailure({ ok: false, error: "unavailable" });
    } finally {
      setSending(false);
    }
  }

  const shownFiles = savedFiles.filter((f) => !removed.includes(f.id));

  return (
    <section
      className="rounded-xl border border-border bg-card text-card-foreground shadow-sm"
      data-hr-settings
    >
      {failure ? <FailureNote failure={failure} /> : null}
      {RULE_KINDS.map((kind) => (
        <RulesSection
          key={kind}
          kind={kind}
          rules={rules[kind]}
          errors={errors}
          onAdd={() => addRule(kind)}
          onRemove={(key) => removeRule(kind, key)}
          onChange={(key, field, value) => setRule(kind, key, field, value)}
        />
      ))}

      <div className="flex flex-col gap-4 border-b border-border p-5 lg:p-6" data-files>
        <SectionHead
          icon={<FolderIcon className="size-5" />}
          title={t("files.title")}
          count={t("files.count", { count: shownFiles.length + added.length })}
          id="hr-files-title"
        />
        <DropZone onPick={pick} />
        {shownFiles.length + added.length > 0 ? (
          <ul className="flex flex-col gap-3" aria-labelledby="hr-files-title">
            {shownFiles.map((file) => (
              <FileRow
                key={file.id}
                name={file.name}
                src={file.src}
                href={file.src}
                testId={file.id}
                onRemove={() => setRemoved((r) => [...r, file.id])}
              />
            ))}
            {added.map((f) => (
              <FileRow
                key={f.key}
                name={f.file.name}
                src={f.src}
                href={null}
                testId={f.key}
                pending
                onRemove={() => {
                  if (f.src) URL.revokeObjectURL(f.src);
                  setAdded((a) => a.filter((x) => x.key !== f.key));
                }}
              />
            ))}
          </ul>
        ) : null}
      </div>

      <footer className="flex flex-wrap items-center gap-3 p-5 lg:p-6">
        <button
          type="button"
          onClick={save}
          disabled={sending}
          aria-busy={sending || undefined}
          className="inline-flex h-11 min-w-[6.5rem] items-center justify-center rounded-lg bg-primary px-6 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
          data-save
        >
          {sending ? t("saving") : t("save")}
        </button>
        <Link
          href={hrRoutes.settings}
          onClick={() => {
            setRules(savedRules);
            setRemoved([]);
            setAdded([]);
            setTried(false);
            setFailure(null);
          }}
          className="inline-flex h-11 items-center justify-center rounded-lg border border-border bg-muted/40 px-5 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          data-cancel
        >
          {t("cancel")}
        </Link>
      </footer>
    </section>
  );
}

function SectionHead({
  icon,
  title,
  count,
  id,
  action,
}: {
  icon: ReactNode;
  title: string;
  count: string;
  id: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-accent/60 text-primary">
          {icon}
        </span>
        <div>
          <h2 id={id} className="text-base font-bold text-foreground">
            {title}
          </h2>
          <p className="text-xs text-muted-foreground" data-count>
            {count}
          </p>
        </div>
      </div>
      {action}
    </div>
  );
}

function RulesSection({
  kind,
  rules,
  errors,
  onAdd,
  onRemove,
  onChange,
}: {
  kind: RuleKind;
  rules: RuleDraft[];
  errors: Record<string, string>;
  onAdd: () => void;
  onRemove: (key: string) => void;
  onChange: (key: string, field: RuleField, value: string) => void;
}) {
  const t = useTranslations("web.business.hr.settings");
  const titleId = `hr-${kind}-title`;
  const cell = "px-3 py-3 text-start";
  const unitInput = (rule: RuleDraft, i: number, field: RuleField) => {
    const error = errors[`${kind}.${i}.${field}`];
    const id = `hr-${kind}-${i}-${field}`;
    return (
      <div className="flex flex-col gap-1">
        <div
          className={cn(
            "flex h-10 w-full max-w-[12rem] overflow-hidden rounded-lg border bg-card focus-within:ring-2 focus-within:ring-ring",
            error ? "border-destructive" : "border-border",
          )}
        >
          <label htmlFor={id} className="sr-only">
            {t(`columns.${field}`)} {i + 1}
          </label>
          <input
            id={id}
            type="text"
            inputMode={field === "percent" ? "decimal" : "numeric"}
            autoComplete="off"
            maxLength={12}
            value={rule[field]}
            onChange={(e) => onChange(rule.key, field, e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            className="min-w-0 flex-1 bg-transparent px-3 text-sm font-bold text-foreground focus-visible:outline-none"
          />
          <span
            aria-hidden="true"
            className={cn(
              "flex items-center border-s border-border bg-muted/40 px-3 text-xs text-muted-foreground",
              field === "percent" && "font-bold text-primary",
            )}
          >
            {field === "percent" ? "%" : t("minute")}
          </span>
        </div>
        {error ? (
          <p
            id={`${id}-error`}
            className="text-xs font-medium text-destructive"
            data-field-error={id}
          >
            {t(`errors.${error}`)}
          </p>
        ) : null}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-4 border-b border-border p-5 lg:p-6" data-rules={kind}>
      <SectionHead
        icon={kind === "extra" ? <ClockIcon className="size-5" /> : <LateIcon className="size-5" />}
        title={t(`${kind}.title`)}
        count={t("rangeCount", { count: rules.length })}
        id={titleId}
        action={
          <button type="button" onClick={onAdd} className={addButton} data-add-rule={kind}>
            <PlusIcon className="size-4" />
            {t("add")}
          </button>
        }
      />
      {rules.length === 0 ? (
        <div
          className="flex items-center justify-center gap-2 rounded-lg border border-border bg-muted/20 px-4 py-8 text-sm text-muted-foreground"
          data-empty={kind}
        >
          <ClockIcon className="size-4" />
          {t("empty")}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[40rem] border-collapse" aria-labelledby={titleId}>
            <thead className="bg-muted/40 text-xs font-medium text-muted-foreground">
              <tr>
                <th scope="col" className={cn(cell, "w-14")}>
                  #
                </th>
                <th scope="col" className={cell}>
                  {t("columns.from")}
                </th>
                <th scope="col" className={cell}>
                  {t("columns.to")}
                </th>
                <th scope="col" className={cell}>
                  {t("columns.percent")}
                </th>
                <th scope="col" className={cn(cell, "w-14")}>
                  <span className="sr-only">{t("remove")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rules.map((rule, i) => (
                <tr key={rule.key} className="border-t border-border align-top" data-rule={i}>
                  <td className={cn(cell, "pt-5 text-xs font-bold text-foreground")} dir="ltr">
                    {String(i + 1).padStart(2, "0")}
                  </td>
                  <td className={cell}>{unitInput(rule, i, "from")}</td>
                  <td className={cell}>{unitInput(rule, i, "to")}</td>
                  <td className={cell}>{unitInput(rule, i, "percent")}</td>
                  <td className={cell}>
                    <button
                      type="button"
                      onClick={() => onRemove(rule.key)}
                      aria-label={t("removeRange", { index: i + 1 })}
                      className={trashButton}
                      data-remove-rule={i}
                    >
                      <TrashIcon className="size-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function DropZone({ onPick }: { onPick: (files: FileList | null) => void }) {
  const t = useTranslations("web.business.hr.settings.files");
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        onPick(e.dataTransfer.files);
      }}
      className={cn(
        "flex flex-col items-center gap-2 rounded-xl border border-dashed px-6 py-8 text-center transition-colors",
        over ? "border-primary bg-accent/60" : "border-primary/40 bg-accent/20",
      )}
      data-dropzone
    >
      <UploadFileIcon className="size-12 text-primary" />
      <p className="text-sm font-bold text-foreground">{t("drop")}</p>
      <p className="text-xs text-muted-foreground">{t("or")}</p>
      <label
        htmlFor="hr-files-input"
        className="mt-1 inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-4 text-xs font-bold text-primary hover:bg-accent focus-within:ring-2 focus-within:ring-ring"
      >
        <FolderIcon className="size-4" />
        {t("browse")}
      </label>
      <input
        ref={input}
        id="hr-files-input"
        type="file"
        multiple
        accept={FILE_ACCEPT}
        className="sr-only"
        onChange={(e) => {
          onPick(e.target.files);
          if (input.current) input.current.value = "";
        }}
      />
    </div>
  );
}

function FileRow({
  name,
  src,
  href,
  testId,
  pending,
  onRemove,
}: {
  name: string;
  src: string | null;
  /** Saved image files open in a new tab. */
  href: string | null;
  testId: string;
  pending?: boolean;
  onRemove: () => void;
}) {
  const t = useTranslations("web.business.hr.settings.files");
  const thumb = src ? (
    // eslint-disable-next-line @next/next/no-img-element -- a local preview or the same-origin media proxy
    <img
      src={src}
      alt=""
      className="size-10 shrink-0 rounded-md border border-border object-cover"
    />
  ) : (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-md border border-border bg-muted/40 text-muted-foreground">
      <FileIcon className="size-5" />
    </span>
  );
  return (
    <li
      className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5"
      data-file={testId}
      data-pending={pending ? "true" : undefined}
    >
      <div className="flex min-w-0 items-center gap-3">
        {thumb}
        {href ? (
          <a
            href={href}
            target="_blank"
            rel="noreferrer"
            className="truncate text-sm font-bold text-foreground hover:underline"
            dir="ltr"
          >
            {name}
          </a>
        ) : (
          <span className="truncate text-sm font-bold text-foreground" dir="ltr">
            {name}
          </span>
        )}
        {pending ? (
          <span className="shrink-0 text-xs text-muted-foreground">{t("pending")}</span>
        ) : null}
      </div>
      <button
        type="button"
        onClick={onRemove}
        aria-label={t("remove", { name })}
        className={trashButton}
        data-remove-file
      >
        <TrashIcon className="size-4" />
      </button>
    </li>
  );
}

function FailureNote({ failure }: { failure: Failure }) {
  const t = useTranslations("web.business.hr.settings.failure");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, [failure]);
  const key = failure.error === "pick" ? failure.problem : failure.error;
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      data-form-error={key}
      className="m-5 mb-0 flex flex-col gap-1 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive focus-visible:outline-none lg:m-6 lg:mb-0"
    >
      <p className="font-bold">{t(key)}</p>
      {"message" in failure && failure.message ? (
        <p className="whitespace-pre-line">{failure.message}</p>
      ) : null}
    </div>
  );
}

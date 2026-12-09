"use client";

import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { IconComponent } from "@/components/business/icons";
import { cleanContractHtml, contractStats } from "@/lib/business/contract-html";
import {
  AlignCenterIcon,
  AlignJustifyIcon,
  AlignLeftIcon,
  AlignRightIcon,
  BoldIcon,
  BulletListIcon,
  ClearFormatIcon,
  CodeIcon,
  HighlightIcon,
  IndentIcon,
  ItalicIcon,
  NumberListIcon,
  OutdentIcon,
  QuoteIcon,
  RedoIcon,
  StrikeIcon,
  SubscriptIcon,
  SuperscriptIcon,
  TextColorIcon,
  UnderlineIcon,
  UndoIcon,
} from "./contract-icons";

/**
 * The contract text editor: a toolbar over an editable area, the word and character counts
 * under it. It writes HTML with tags and attributes only (no `style`, which the CSP blocks):
 * the browser's editing commands with `styleWithCSS` off (`<strong>`, `<ol>`, `<font color>`),
 * and `align`/`<mark>` set here. The HTML goes to the form in a hidden input; the server
 * action cleans it again (src/lib/business/contract-html.ts).
 */

const BLOCKS = "p,div,h1,h2,h3,h4,li,blockquote,pre";
const EMPTY = "<p><br></p>";
const BLOCK_FORMATS = ["p", "h1", "h2", "h3"] as const;
type BlockFormat = (typeof BLOCK_FORMATS)[number];
type Align = "right" | "center" | "left" | "justify";

/** Commands whose on/off state the toolbar shows (aria-pressed). */
const STATE_COMMANDS = [
  "bold",
  "italic",
  "underline",
  "strikeThrough",
  "subscript",
  "superscript",
  "insertUnorderedList",
  "insertOrderedList",
] as const;
type StateCommand = (typeof STATE_COMMANDS)[number];

type Props = {
  name: string;
  /** Clean HTML to start with (contractEditorHtml). */
  initialHtml: string;
  labelId: string;
  placeholder: string;
  invalid?: boolean;
  describedBy?: string;
  /** Called with the clean HTML after every change. */
  onChange?: (html: string) => void;
};

function ToolButton({
  label,
  icon: Icon,
  onRun,
  pressed,
  flipInRtl,
  testId,
}: {
  label: string;
  icon: IconComponent;
  onRun: () => void;
  pressed?: boolean;
  flipInRtl?: boolean;
  testId: string;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      data-tool={testId}
      // Keep the selection in the text while the button is pressed.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onRun}
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        pressed && "bg-accent text-primary",
      )}
    >
      <Icon className={cn("size-[1.125rem]", flipInRtl && "rtl:-scale-x-100")} />
    </button>
  );
}

const Divider = () => <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 bg-border" />;

function Group({ children }: { children: ReactNode }) {
  return <div className="flex items-center gap-0.5">{children}</div>;
}

export function RichTextEditor({
  name,
  initialHtml,
  labelId,
  placeholder,
  invalid,
  describedBy,
  onChange,
}: Props) {
  const t = useTranslations("web.business.contracts.editor");
  const editorRef = useRef<HTMLDivElement>(null);
  const saved = useRef<Range | null>(null);
  // An empty editor starts with an empty paragraph, so the first line is a <p> too.
  const [initial] = useState(initialHtml || EMPTY);
  const [html, setHtml] = useState(initialHtml || EMPTY);
  const [active, setActive] = useState<Partial<Record<StateCommand, boolean>>>({});
  const [block, setBlock] = useState<BlockFormat>("p");

  const changed = useRef(onChange);
  useEffect(() => {
    changed.current = onChange;
  }, [onChange]);

  const sync = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const next = cleanContractHtml(editor.innerHTML);
    setHtml(next);
    changed.current?.(next);
  }, []);

  /** Text typed straight into the editor (after "select all, delete") goes into a paragraph. */
  const onInput = () => {
    const editor = editorRef.current;
    const loose = editor
      ? [...editor.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim())
      : false;
    if (loose) document.execCommand("formatBlock", false, "<p>");
    sync();
  };

  /** The toolbar state of the current selection. */
  const refresh = useCallback(() => {
    const next: Partial<Record<StateCommand, boolean>> = {};
    for (const command of STATE_COMMANDS) {
      try {
        next[command] = document.queryCommandState(command);
      } catch {
        next[command] = false;
      }
    }
    setActive(next);
    const value = document.queryCommandValue("formatBlock").toLowerCase();
    setBlock((BLOCK_FORMATS as readonly string[]).includes(value) ? (value as BlockFormat) : "p");
  }, []);

  useEffect(() => {
    // New lines are paragraphs (not <div>), and commands write tags, not style="".
    document.execCommand("defaultParagraphSeparator", false, "p");
    const onSelection = () => {
      const editor = editorRef.current;
      const selection = document.getSelection();
      if (!editor || !selection || selection.rangeCount === 0) return;
      const range = selection.getRangeAt(0);
      if (!editor.contains(range.commonAncestorContainer)) return;
      saved.current = range.cloneRange();
      refresh();
    };
    document.addEventListener("selectionchange", onSelection);
    // The form's reset button ("Reset" / "Undo changes") puts the first text back.
    const form = editorRef.current?.closest("form");
    const onReset = () => {
      if (editorRef.current) editorRef.current.innerHTML = initial;
      setHtml(initial);
      changed.current?.(initial);
    };
    form?.addEventListener("reset", onReset);
    return () => {
      document.removeEventListener("selectionchange", onSelection);
      form?.removeEventListener("reset", onReset);
    };
  }, [initial, refresh]);

  /** Focus the text with the last selection (a select or the colour picker took the focus). */
  const restore = () => {
    const editor = editorRef.current;
    if (!editor) return null;
    editor.focus();
    const selection = document.getSelection();
    if (selection && saved.current && editor.contains(saved.current.commonAncestorContainer)) {
      selection.removeAllRanges();
      selection.addRange(saved.current);
    }
    return selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
  };

  const exec = (command: string, value?: string) => {
    restore();
    document.execCommand("styleWithCSS", false, "false");
    document.execCommand(command, false, value);
    sync();
    refresh();
  };

  /** The innermost blocks the selection touches (the text is wrapped in a paragraph first). */
  const selectedBlocks = (range: Range): HTMLElement[] => {
    const editor = editorRef.current;
    if (!editor) return [];
    const leaves = [...editor.querySelectorAll<HTMLElement>(BLOCKS)].filter(
      (el) => range.intersectsNode(el) && !el.querySelector(BLOCKS),
    );
    if (leaves.length) return leaves;
    const start = range.startContainer;
    const own = (start instanceof HTMLElement ? start : start.parentElement)?.closest(BLOCKS);
    return own instanceof HTMLElement && editor.contains(own) ? [own] : [];
  };

  const align = (value: Align) => {
    let range = restore();
    if (!range) return;
    let blocks = selectedBlocks(range);
    if (!blocks.length) {
      document.execCommand("formatBlock", false, "<p>");
      range = document.getSelection()?.getRangeAt(0) ?? range;
      blocks = selectedBlocks(range);
    }
    const all = blocks.every((el) => el.getAttribute("align") === value);
    for (const el of blocks) {
      if (all) el.removeAttribute("align");
      else el.setAttribute("align", value);
    }
    sync();
  };

  /** Code and quote blocks: on, or back to a paragraph when the text already is one. */
  const toggleBlock = (tag: "pre" | "blockquote") => {
    restore();
    const current = document.queryCommandValue("formatBlock").toLowerCase();
    exec("formatBlock", current === tag ? "<p>" : `<${tag}>`);
  };

  const marksIn = (range: Range): HTMLElement[] => {
    const editor = editorRef.current;
    if (!editor) return [];
    const start = range.startContainer;
    const around = (start instanceof HTMLElement ? start : start.parentElement)?.closest("mark");
    const inside = [...editor.querySelectorAll<HTMLElement>("mark")].filter((m) =>
      range.intersectsNode(m),
    );
    return around instanceof HTMLElement && editor.contains(around)
      ? [around, ...inside.filter((m) => m !== around)]
      : inside;
  };

  const unwrap = (el: HTMLElement) => {
    el.replaceWith(...el.childNodes);
  };

  /** Highlight: the selection in a <mark>, or the marks it touches removed. */
  const highlight = () => {
    const range = restore();
    if (!range) return;
    const marks = marksIn(range);
    if (marks.length) {
      marks.forEach(unwrap);
      sync();
      return;
    }
    if (range.collapsed) return;
    const holder = document.createElement("div");
    holder.append(range.cloneContents());
    exec("insertHTML", `<mark>${cleanContractHtml(holder.innerHTML)}</mark>`);
  };

  const clearFormat = () => {
    const range = restore();
    if (range) marksIn(range).forEach(unwrap);
    exec("removeFormat");
  };

  const onPaste = (event: React.ClipboardEvent<HTMLDivElement>) => {
    // Pasted HTML (Word, web pages) keeps only the allowed tags; plain text stays text.
    event.preventDefault();
    const pasted = event.clipboardData.getData("text/html");
    if (pasted) exec("insertHTML", cleanContractHtml(pasted));
    else exec("insertText", event.clipboardData.getData("text/plain"));
  };

  const stats = contractStats(html);
  const empty = stats.chars === 0 && !/<(ul|ol|h[1-4]|blockquote|pre)\b/.test(html);

  return (
    <div
      className={cn(
        "flex flex-col overflow-hidden rounded-lg border bg-card focus-within:ring-2 focus-within:ring-ring",
        invalid ? "border-destructive" : "border-border",
      )}
    >
      <div
        role="toolbar"
        aria-label={t("toolbar")}
        aria-controls="contract-editor"
        className="flex flex-wrap items-center gap-y-1 border-b border-border bg-muted px-2 py-1.5"
      >
        <Group>
          <label htmlFor="contract-editor-block" className="sr-only">
            {t("block")}
          </label>
          <select
            id="contract-editor-block"
            value={block}
            data-tool="block"
            onChange={(event) => {
              const value = event.target.value as BlockFormat;
              setBlock(value);
              exec("formatBlock", `<${value}>`);
            }}
            className="h-8 rounded-md border border-border bg-card px-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {BLOCK_FORMATS.map((format) => (
              <option key={format} value={format}>
                {t(`blocks.${format}`)}
              </option>
            ))}
          </select>
        </Group>
        <Divider />
        <Group>
          <ToolButton
            testId="undo"
            label={t("undo")}
            icon={UndoIcon}
            onRun={() => exec("undo")}
            flipInRtl
          />
          <ToolButton
            testId="redo"
            label={t("redo")}
            icon={RedoIcon}
            onRun={() => exec("redo")}
            flipInRtl
          />
        </Group>
        <Divider />
        <Group>
          <ToolButton
            testId="bold"
            label={t("bold")}
            icon={BoldIcon}
            pressed={!!active.bold}
            onRun={() => exec("bold")}
          />
          <ToolButton
            testId="italic"
            label={t("italic")}
            icon={ItalicIcon}
            pressed={!!active.italic}
            onRun={() => exec("italic")}
          />
          <ToolButton
            testId="underline"
            label={t("underline")}
            icon={UnderlineIcon}
            pressed={!!active.underline}
            onRun={() => exec("underline")}
          />
          <ToolButton
            testId="strike"
            label={t("strike")}
            icon={StrikeIcon}
            pressed={!!active.strikeThrough}
            onRun={() => exec("strikeThrough")}
          />
        </Group>
        <Divider />
        <Group>
          <ToolButton
            testId="code"
            label={t("code")}
            icon={CodeIcon}
            onRun={() => toggleBlock("pre")}
          />
          <ToolButton
            testId="quote"
            label={t("quote")}
            icon={QuoteIcon}
            onRun={() => toggleBlock("blockquote")}
          />
          <ToolButton
            testId="bullets"
            label={t("bulletList")}
            icon={BulletListIcon}
            pressed={!!active.insertUnorderedList}
            onRun={() => exec("insertUnorderedList")}
            flipInRtl
          />
          <ToolButton
            testId="numbers"
            label={t("numberList")}
            icon={NumberListIcon}
            pressed={!!active.insertOrderedList}
            onRun={() => exec("insertOrderedList")}
          />
          <ToolButton
            testId="outdent"
            label={t("outdent")}
            icon={OutdentIcon}
            onRun={() => exec("outdent")}
            flipInRtl
          />
          <ToolButton
            testId="indent"
            label={t("indent")}
            icon={IndentIcon}
            onRun={() => exec("indent")}
            flipInRtl
          />
        </Group>
        <Divider />
        <Group>
          <ToolButton
            testId="align-right"
            label={t("alignRight")}
            icon={AlignRightIcon}
            onRun={() => align("right")}
          />
          <ToolButton
            testId="align-center"
            label={t("alignCenter")}
            icon={AlignCenterIcon}
            onRun={() => align("center")}
          />
          <ToolButton
            testId="align-left"
            label={t("alignLeft")}
            icon={AlignLeftIcon}
            onRun={() => align("left")}
          />
          <ToolButton
            testId="align-justify"
            label={t("alignJustify")}
            icon={AlignJustifyIcon}
            onRun={() => align("justify")}
          />
        </Group>
        <Divider />
        <Group>
          <ToolButton
            testId="superscript"
            label={t("superscript")}
            icon={SuperscriptIcon}
            pressed={!!active.superscript}
            onRun={() => exec("superscript")}
          />
          <ToolButton
            testId="subscript"
            label={t("subscript")}
            icon={SubscriptIcon}
            pressed={!!active.subscript}
            onRun={() => exec("subscript")}
          />
        </Group>
        <Divider />
        <Group>
          <label
            title={t("textColor")}
            className="relative inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-within:ring-2 focus-within:ring-ring"
            onMouseDown={() => {
              const selection = document.getSelection();
              const editor = editorRef.current;
              if (editor && selection && selection.rangeCount > 0) {
                const range = selection.getRangeAt(0);
                if (editor.contains(range.commonAncestorContainer))
                  saved.current = range.cloneRange();
              }
            }}
          >
            <TextColorIcon className="size-[1.125rem]" />
            <span
              className="absolute inset-x-2 bottom-1 h-0.5 rounded-full bg-current"
              aria-hidden="true"
            />
            <input
              type="color"
              aria-label={t("textColor")}
              data-tool="color"
              onChange={(event) => exec("foreColor", event.target.value)}
              className="absolute inset-0 size-full cursor-pointer opacity-0"
            />
          </label>
          <ToolButton
            testId="highlight"
            label={t("highlight")}
            icon={HighlightIcon}
            onRun={highlight}
          />
          <ToolButton
            testId="clear"
            label={t("clear")}
            icon={ClearFormatIcon}
            onRun={clearFormat}
          />
        </Group>
      </div>

      <div className="relative">
        {empty ? (
          <p
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-4 top-4 text-sm text-muted-foreground"
          >
            {placeholder}
          </p>
        ) : null}
        <div
          id="contract-editor"
          ref={editorRef}
          role="textbox"
          aria-multiline="true"
          aria-labelledby={labelId}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          contentEditable
          suppressContentEditableWarning
          data-contract-editor
          tabIndex={0}
          onInput={onInput}
          onBlur={sync}
          onPaste={onPaste}
          onKeyUp={refresh}
          onMouseUp={refresh}
          dangerouslySetInnerHTML={{ __html: initial }}
          className={cn(
            "min-h-60 px-4 py-4 text-sm leading-relaxed text-foreground focus-visible:outline-none",
            "[&_blockquote]:border-s-4 [&_blockquote]:border-border [&_blockquote]:ps-4 [&_blockquote]:text-muted-foreground",
            "[&_h1]:text-2xl [&_h1]:font-bold [&_h2]:text-xl [&_h2]:font-bold [&_h3]:text-lg [&_h3]:font-bold",
            "[&_ol]:list-decimal [&_ol]:ps-6 [&_ul]:list-disc [&_ul]:ps-6",
            "[&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-3 [&_pre]:font-mono [&_pre]:text-xs [&_code]:font-mono",
            "[&_mark]:rounded-sm [&_mark]:bg-highlight/40 [&_mark]:text-foreground [&_p]:min-h-[1lh]",
          )}
        />
      </div>

      <input type="hidden" name={name} value={html} />

      <div className="flex items-center justify-between border-t border-border px-4 py-2 text-xs text-muted-foreground">
        <span data-contract-words>{t("words", { count: stats.words })}</span>
        <span data-contract-chars>{t("chars", { count: stats.chars })}</span>
      </div>
    </div>
  );
}

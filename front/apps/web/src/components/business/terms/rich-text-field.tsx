"use client";

import { Extension } from "@tiptap/core";
import Highlight from "@tiptap/extension-highlight";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import { CharacterCount, Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import type { IconComponent } from "@/components/business/icons";
import { ErrorText } from "@/components/business/properties/form-parts";
import type { FieldError } from "@/lib/business/properties-form";
import { TERMS_TEXT_MAX, toEditorHtml } from "@/lib/business/terms";
import {
  AlignCenterIcon,
  AlignEndIcon,
  AlignJustifyIcon,
  AlignStartIcon,
  BulletListIcon,
  ChevronDownIcon,
  ClearFormatIcon,
  CodeIcon,
  HighlightIcon,
  IndentIcon,
  OrderedListIcon,
  OutdentIcon,
  QuoteIcon,
  RedoIcon,
  UndoIcon,
} from "./terms-icons";

/**
 * Rich text field of the terms page (Tiptap). It writes plain HTML without `style=""` (the
 * production CSP blocks inline styles): alignment is a `text-align-*` class, the highlight a
 * `<mark>`. The backend keeps the same tags and classes and drops everything else
 * (withunew-back src/reservations/terms/terms-html.ts). Tiptap's own CSS is not injected
 * (`injectCSS: false`; a <style> tag needs the nonce); the classes below style the content.
 * The HTML goes to the server action in a hidden input named `name`.
 */

const ALIGNS = ["start", "center", "end", "justify"] as const;
type Align = (typeof ALIGNS)[number];
type Block = "paragraph" | "h2" | "h3";

/** `align` attribute of paragraphs and headings, written as a class. */
const AlignClass = Extension.create({
  name: "alignClass",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph", "heading"],
        attributes: {
          align: {
            default: null,
            parseHTML: (element: HTMLElement) =>
              ALIGNS.find((a) => a !== "start" && element.classList.contains(`text-align-${a}`)) ??
              null,
            renderHTML: (attributes: Record<string, unknown>) =>
              typeof attributes.align === "string"
                ? { class: `text-align-${attributes.align}` }
                : {},
          },
        },
      },
    ];
  },
});

/** Content styles (theme tokens, logical directions). */
const contentClass = cn(
  "min-h-48 w-full whitespace-pre-wrap break-words px-4 py-3 text-sm leading-7 text-foreground focus-visible:outline-none",
  "[&_h2]:my-2 [&_h2]:text-lg [&_h2]:font-bold [&_h3]:my-2 [&_h3]:text-base [&_h3]:font-bold [&_p]:my-1",
  "[&_ul]:my-1 [&_ul]:list-disc [&_ul]:ps-6 [&_ol]:my-1 [&_ol]:list-decimal [&_ol]:ps-6",
  "[&_blockquote]:my-2 [&_blockquote]:border-s-4 [&_blockquote]:border-border-strong [&_blockquote]:ps-3 [&_blockquote]:text-muted-foreground",
  "[&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:text-xs [&_mark]:rounded-sm [&_mark]:bg-highlight/40 [&_mark]:text-foreground",
  "[&_.text-align-center]:text-center [&_.text-align-end]:text-end [&_.text-align-justify]:text-justify",
  "[&_.is-editor-empty:first-child]:before:pointer-events-none [&_.is-editor-empty:first-child]:before:float-start [&_.is-editor-empty:first-child]:before:h-0 [&_.is-editor-empty:first-child]:before:text-muted-foreground [&_.is-editor-empty:first-child]:before:content-[attr(data-placeholder)]",
);

type Props = {
  name: string;
  label: string;
  placeholder: string;
  /** Saved value: HTML, or plain text of an older client. */
  initial: string;
  error?: FieldError;
};

export function RichTextField({ name, label, placeholder, initial, error }: Props) {
  const id = `field-${name}`;
  const [html, setHtml] = useState(() => toEditorHtml(initial));
  const [count, setCount] = useState<number | null>(null);
  const described = error ? `${id}-error` : undefined;

  const editor = useEditor({
    // Rendered on the client only (the server has no DOM); a box of the same size shows first.
    immediatelyRender: false,
    injectCSS: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        codeBlock: false,
        horizontalRule: false,
        link: false,
      }),
      Subscript,
      Superscript,
      Highlight,
      AlignClass,
      CharacterCount.configure({ limit: TERMS_TEXT_MAX }),
      Placeholder.configure({ placeholder }),
    ],
    content: html,
    editorProps: {
      attributes: {
        id,
        role: "textbox",
        "aria-multiline": "true",
        "aria-labelledby": `${id}-label`,
        ...(described ? { "aria-describedby": described, "aria-invalid": "true" } : {}),
        "data-rich-text": name,
        class: contentClass,
      },
    },
    onCreate: ({ editor: e }) => {
      setHtml(e.isEmpty ? "" : e.getHTML());
      setCount(e.storage.characterCount.characters());
    },
    onUpdate: ({ editor: e }) => {
      setHtml(e.isEmpty ? "" : e.getHTML());
      setCount(e.storage.characterCount.characters());
    },
  });

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <span id={`${id}-label`} className="text-sm font-bold text-foreground">
        {label}
      </span>
      <div
        className={cn(
          "overflow-hidden rounded-lg border bg-card focus-within:ring-2 focus-within:ring-ring",
          error ? "border-destructive" : "border-border",
        )}
      >
        <Toolbar editor={editor} label={label} />
        {editor ? (
          <EditorContent editor={editor} />
        ) : (
          <div className="min-h-48" aria-hidden="true" />
        )}
        <div className="border-t border-border bg-muted px-4 py-1.5 text-xs text-muted-foreground">
          <span dir="ltr" data-char-count={name}>{`${count ?? 0} /${TERMS_TEXT_MAX}`}</span>
        </div>
      </div>
      <input type="hidden" name={name} value={html} />
      <ErrorText id={`${id}-error`} error={error} />
    </div>
  );
}

function ToolButton({
  label,
  onClick,
  active,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      {...(active === undefined ? {} : { "aria-pressed": active })}
      disabled={disabled}
      // Keep the editor's selection: a click on a tool must not move the focus first.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-md text-sm text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 disabled:hover:bg-transparent",
        active && "bg-accent text-primary",
      )}
    >
      {children}
    </button>
  );
}

const Divider = () => <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 bg-border" />;

function iconOf(Icon: IconComponent, flip = false) {
  return <Icon className={cn("size-4", flip && "rtl:-scale-x-100")} />;
}

function Toolbar({ editor, label }: { editor: Editor | null; label: string }) {
  const t = useTranslations("web.business.terms.editor");
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!e) return null;
      const block: Block = e.isActive("heading", { level: 2 })
        ? "h2"
        : e.isActive("heading", { level: 3 })
          ? "h3"
          : "paragraph";
      const align: Align = ALIGNS.find((a) => a !== "start" && e.isActive({ align: a })) ?? "start";
      return {
        block,
        align,
        bold: e.isActive("bold"),
        italic: e.isActive("italic"),
        underline: e.isActive("underline"),
        strike: e.isActive("strike"),
        code: e.isActive("code"),
        quote: e.isActive("blockquote"),
        bullet: e.isActive("bulletList"),
        ordered: e.isActive("orderedList"),
        superscript: e.isActive("superscript"),
        subscript: e.isActive("subscript"),
        highlight: e.isActive("highlight"),
        canUndo: e.can().undo(),
        canRedo: e.can().redo(),
        canIndent: e.can().sinkListItem("listItem"),
        canOutdent: e.can().liftListItem("listItem"),
      };
    },
  });
  const off = !editor || !state;
  const run = (fn: (e: Editor) => void) => () => {
    if (editor) fn(editor);
  };
  const setBlock = (value: string) => {
    if (!editor) return;
    const chain = editor.chain().focus();
    if (value === "h2") chain.setHeading({ level: 2 }).run();
    else if (value === "h3") chain.setHeading({ level: 3 }).run();
    else chain.setParagraph().run();
  };
  const setAlign = (a: Align) =>
    run((e) =>
      e
        .chain()
        .focus()
        .updateAttributes("paragraph", { align: a === "start" ? null : a })
        .updateAttributes("heading", { align: a === "start" ? null : a })
        .run(),
    );

  return (
    <div
      role="toolbar"
      aria-label={t("toolbar", { field: label })}
      className="flex flex-wrap items-center gap-0.5 border-b border-border bg-muted/60 px-2 py-1.5"
    >
      <label className="relative flex items-center">
        <span className="sr-only">{t("style")}</span>
        <select
          value={state?.block ?? "paragraph"}
          disabled={off}
          onChange={(e) => setBlock(e.currentTarget.value)}
          className="h-8 appearance-none rounded-md bg-transparent pe-7 ps-2 text-xs text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="paragraph">{t("paragraph")}</option>
          <option value="h2">{t("heading2")}</option>
          <option value="h3">{t("heading3")}</option>
        </select>
        <ChevronDownIcon className="pointer-events-none absolute end-2 size-3.5 text-muted-foreground" />
      </label>
      <Divider />
      <ToolButton
        label={t("undo")}
        disabled={off || !state.canUndo}
        onClick={run((e) => e.chain().focus().undo().run())}
      >
        {iconOf(UndoIcon, true)}
      </ToolButton>
      <ToolButton
        label={t("redo")}
        disabled={off || !state.canRedo}
        onClick={run((e) => e.chain().focus().redo().run())}
      >
        {iconOf(RedoIcon, true)}
      </ToolButton>
      <Divider />
      <ToolButton
        label={t("bold")}
        active={state?.bold ?? false}
        disabled={off}
        onClick={run((e) => e.chain().focus().toggleBold().run())}
      >
        <span className="font-bold">B</span>
      </ToolButton>
      <ToolButton
        label={t("italic")}
        active={state?.italic ?? false}
        disabled={off}
        onClick={run((e) => e.chain().focus().toggleItalic().run())}
      >
        <span className="font-serif italic">I</span>
      </ToolButton>
      <ToolButton
        label={t("underline")}
        active={state?.underline ?? false}
        disabled={off}
        onClick={run((e) => e.chain().focus().toggleUnderline().run())}
      >
        <span className="underline">U</span>
      </ToolButton>
      <ToolButton
        label={t("strike")}
        active={state?.strike ?? false}
        disabled={off}
        onClick={run((e) => e.chain().focus().toggleStrike().run())}
      >
        <span className="line-through">S</span>
      </ToolButton>
      <Divider />
      <ToolButton
        label={t("code")}
        active={state?.code ?? false}
        disabled={off}
        onClick={run((e) => e.chain().focus().toggleCode().run())}
      >
        {iconOf(CodeIcon)}
      </ToolButton>
      <ToolButton
        label={t("quote")}
        active={state?.quote ?? false}
        disabled={off}
        onClick={run((e) => e.chain().focus().toggleBlockquote().run())}
      >
        {iconOf(QuoteIcon)}
      </ToolButton>
      <ToolButton
        label={t("bulletList")}
        active={state?.bullet ?? false}
        disabled={off}
        onClick={run((e) => e.chain().focus().toggleBulletList().run())}
      >
        {iconOf(BulletListIcon, true)}
      </ToolButton>
      <ToolButton
        label={t("orderedList")}
        active={state?.ordered ?? false}
        disabled={off}
        onClick={run((e) => e.chain().focus().toggleOrderedList().run())}
      >
        {iconOf(OrderedListIcon, true)}
      </ToolButton>
      <ToolButton
        label={t("indent")}
        disabled={off || !state.canIndent}
        onClick={run((e) => e.chain().focus().sinkListItem("listItem").run())}
      >
        {iconOf(IndentIcon, true)}
      </ToolButton>
      <ToolButton
        label={t("outdent")}
        disabled={off || !state.canOutdent}
        onClick={run((e) => e.chain().focus().liftListItem("listItem").run())}
      >
        {iconOf(OutdentIcon, true)}
      </ToolButton>
      <Divider />
      <ToolButton
        label={t("alignStart")}
        active={state?.align === "start"}
        disabled={off}
        onClick={setAlign("start")}
      >
        {iconOf(AlignStartIcon, true)}
      </ToolButton>
      <ToolButton
        label={t("alignCenter")}
        active={state?.align === "center"}
        disabled={off}
        onClick={setAlign("center")}
      >
        {iconOf(AlignCenterIcon)}
      </ToolButton>
      <ToolButton
        label={t("alignEnd")}
        active={state?.align === "end"}
        disabled={off}
        onClick={setAlign("end")}
      >
        {iconOf(AlignEndIcon, true)}
      </ToolButton>
      <ToolButton
        label={t("alignJustify")}
        active={state?.align === "justify"}
        disabled={off}
        onClick={setAlign("justify")}
      >
        {iconOf(AlignJustifyIcon)}
      </ToolButton>
      <Divider />
      <ToolButton
        label={t("superscript")}
        active={state?.superscript ?? false}
        disabled={off}
        onClick={run((e) => e.chain().focus().toggleSuperscript().run())}
      >
        <span dir="ltr">
          x<sup>2</sup>
        </span>
      </ToolButton>
      <ToolButton
        label={t("subscript")}
        active={state?.subscript ?? false}
        disabled={off}
        onClick={run((e) => e.chain().focus().toggleSubscript().run())}
      >
        <span dir="ltr">
          x<sub>2</sub>
        </span>
      </ToolButton>
      <ToolButton
        label={t("highlight")}
        active={state?.highlight ?? false}
        disabled={off}
        onClick={run((e) => e.chain().focus().toggleHighlight().run())}
      >
        {iconOf(HighlightIcon)}
      </ToolButton>
      <ToolButton
        label={t("clear")}
        disabled={off}
        onClick={run((e) => e.chain().focus().unsetAllMarks().clearNodes().run())}
      >
        {iconOf(ClearFormatIcon)}
      </ToolButton>
    </div>
  );
}

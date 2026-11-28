"use client";

import { cn } from "@withu/ui";
import { useState } from "react";
import { ChevronEndIcon } from "@/components/icons";

/** One workspace a user can work in (admin today; a landlord workspace can be added later). */
export type Workspace = {
  key: string;
  title: string;
  subtitle: string;
  /** Letter shown in the square badge. */
  initial: string;
  /** Where switching to this workspace goes (another app or path). */
  href: string;
};

type Props = {
  workspaces: readonly Workspace[];
  currentKey: string;
  /** Accessible name of the switch button / list. */
  label: string;
};

function Card({ workspace, trailing }: { workspace: Workspace; trailing?: React.ReactNode }) {
  return (
    <>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary text-base font-bold text-primary-foreground">
        {workspace.initial}
      </span>
      <span className="flex min-w-0 flex-1 flex-col text-start">
        <span className="truncate text-sm font-bold text-foreground">{workspace.title}</span>
        <span className="truncate text-xs text-muted-foreground">{workspace.subtitle}</span>
      </span>
      {trailing}
    </>
  );
}

/**
 * The workspace card at the top of the sidebar. With one workspace it is a plain card; with more
 * it opens a list to switch, so a landlord/admin switch only needs another entry in `workspaces`.
 */
export function WorkspaceSwitcher({ workspaces, currentKey, label }: Props) {
  const [open, setOpen] = useState(false);
  const current = workspaces.find((w) => w.key === currentKey) ?? workspaces[0];
  if (!current) return null;
  const others = workspaces.filter((w) => w.key !== current.key);
  const chevron = (
    <ChevronEndIcon className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" />
  );
  const box = "flex w-full items-center gap-3 rounded-lg border border-border bg-card p-3";

  if (others.length === 0) {
    return (
      <div className={box} data-testid="workspace-card">
        <Card workspace={current} trailing={chevron} />
      </div>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        className={cn(box, "transition-colors hover:bg-accent")}
        aria-label={label}
        aria-expanded={open}
        aria-controls="workspace-list"
        onClick={() => setOpen((v) => !v)}
      >
        <Card workspace={current} trailing={chevron} />
      </button>
      {open ? (
        <ul
          id="workspace-list"
          aria-label={label}
          className="absolute inset-x-0 top-full z-20 mt-1 rounded-lg border border-border bg-popover p-1 shadow-lg"
        >
          {others.map((w) => (
            <li key={w.key}>
              <a href={w.href} className="flex items-center gap-3 rounded-md p-2 hover:bg-accent">
                <Card workspace={w} />
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

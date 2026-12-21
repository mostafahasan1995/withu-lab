"use client";

import { cn } from "@withu/ui";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { clauseAnchor } from "@/lib/content/site-content";

type Item = { number: number; title: string };

/**
 * The side list of the clauses (design A-04): a click scrolls to the clause, and the clause in
 * view is highlighted while the page scrolls. On phones it sits above the content.
 */
export function ClauseNav({ items, label }: { items: Item[]; label: string }) {
  const [active, setActive] = useState(items[0]?.number ?? 0);
  /** The clause picked in the list stays active until the user scrolls by hand. */
  const picked = useRef<number | null>(null);

  useEffect(() => {
    const targets = items
      .map((item) => document.getElementById(clauseAnchor(item.number)))
      .filter((el): el is HTMLElement => el !== null);
    if (!targets.length) return;
    // The active clause is the last one whose top has passed a line at 30% of the window.
    const update = () => {
      if (picked.current !== null) return;
      const line = window.innerHeight * 0.3;
      let current = targets[0];
      for (const el of targets) {
        if (el.getBoundingClientRect().top <= line) current = el;
      }
      // At the very bottom the last clause counts, even when it never reaches the line.
      const atEnd =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      const target = atEnd ? (targets.at(-1) ?? current) : current;
      setActive(Number(target?.dataset.clause ?? items[0]?.number ?? 0));
    };
    const observer = new IntersectionObserver(update, {
      rootMargin: "0px 0px -70% 0px",
      threshold: [0, 1],
    });
    targets.forEach((el) => observer.observe(el));
    const release = () => {
      picked.current = null;
    };
    const handInput = ["wheel", "touchstart", "keydown", "mousedown"] as const;
    handInput.forEach((name) => window.addEventListener(name, release, { passive: true }));
    window.addEventListener("scroll", update, { passive: true });
    update();
    return () => {
      observer.disconnect();
      handInput.forEach((name) => window.removeEventListener(name, release));
      window.removeEventListener("scroll", update);
    };
  }, [items]);

  const go = (event: MouseEvent<HTMLAnchorElement>, number: number) => {
    const target = document.getElementById(clauseAnchor(number));
    if (!target) return;
    event.preventDefault();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    window.history.replaceState(null, "", `#${clauseAnchor(number)}`);
    picked.current = number;
    setActive(number);
    target.focus({ preventScroll: true });
  };

  return (
    <nav
      aria-label={label}
      data-clause-nav
      className="rounded-2xl border border-border bg-card p-3 shadow-sm lg:sticky lg:top-6"
    >
      <ol className="flex flex-col gap-1">
        {items.map((item) => {
          const on = item.number === active;
          return (
            <li key={item.number}>
              <a
                href={`#${clauseAnchor(item.number)}`}
                onClick={(event) => go(event, item.number)}
                aria-current={on ? "location" : undefined}
                data-clause-link={item.number}
                className={cn(
                  "flex min-h-12 items-center gap-3 rounded-xl px-3 py-2 text-sm font-bold transition-colors duration-(--duration-fast) focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  on ? "bg-accent text-primary" : "text-muted-foreground hover:bg-muted",
                )}
              >
                <span
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-lg text-sm font-bold",
                    on ? "bg-primary text-primary-foreground" : "bg-muted text-primary",
                  )}
                >
                  {item.number}
                </span>
                <span className="min-w-0 flex-1 leading-6">{item.title}</span>
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

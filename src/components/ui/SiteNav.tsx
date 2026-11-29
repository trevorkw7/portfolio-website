"use client";

import React, { useEffect, useState } from "react";

const sections = ["about", "experience", "research"];

type Props = {
  /** Always shown, instead of sliding in after the hero. */
  pinned?: boolean;
  /** Where the home page is from here: "" on the home page itself, "/" elsewhere. */
  home?: string;
  /** The page this nav is on, if it is one of the links. */
  current?: "photographs";
};

/**
 * The site's top bar. It is the same bar on every section: one height, one
 * column, the wordmark at the left and the same four links at the right, the
 * current section marked by a hairline in the text's own colour. Only the
 * surface changes with the page it sits on. On the home page it stays out of
 * the hero and slides in once the visitor has scrolled past it; elsewhere it
 * is pinned. The research write-ups are static HTML and draw the identical
 * bar themselves (public/research/llm-robot-interface/sitebar.css); keep the
 * two in step.
 *
 * Every link is marked the same way when it is where the visitor is: the
 * page's own link on the photographs, and on the home page whichever section
 * is under the bar. Links between pages are plain anchors on purpose: the
 * browser then carries the bar across the navigation and cross-fades the
 * page beneath it (see "Moving between sections" in globals.css).
 */
export function SiteNav({ pinned = false, home = "", current }: Props) {
  const [scrolled, setScrolled] = useState(false);
  const [here, setHere] = useState<string | null>(null);
  const visible = pinned || scrolled;
  const spy = !pinned && home === "";

  useEffect(() => {
    if (pinned) return;
    const root = document.documentElement;
    // Arriving at /#about and the like, the bar is already in place in the
    // first frame (layout.tsx sets data-deep before paint). Hand it back to
    // this component once it has caught up, so it never slides in late.
    const release = () => {
      if (root.dataset.deep) requestAnimationFrame(() => delete root.dataset.deep);
    };
    const onScroll = () => {
      const past = window.scrollY > window.innerHeight * 0.85;
      setScrolled(past);
      if (past) release();
      if (!spy) return;
      let at: string | null = null;
      for (const id of sections) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= window.innerHeight * 0.35) at = id;
      }
      setHere(past ? at : null);
    };
    onScroll();
    const giveUp = window.setTimeout(release, 1500);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.clearTimeout(giveUp);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [pinned, spy]);

  const surface =
    'bg-white/85 border-gray-200 text-gray-600 dark:bg-black/80 dark:border-gray-800 dark:text-gray-300';
  const wordmark = 'text-gray-900 dark:text-white';
  const hover = 'hover:text-gray-900 dark:hover:text-white';
  const column = "max-w-[1200px] px-[clamp(20px,5vw,48px)]";
  const tab = visible ? 0 : -1;
  // One treatment for every link: a hairline that is there or not.
  const link = (on: boolean) =>
    `underline underline-offset-[6px] decoration-1 transition-colors duration-300 ${hover} ${
      on ? `${wordmark} decoration-current` : "decoration-transparent"
    }`;

  return (
    <nav
      aria-label="Site"
      aria-hidden={!visible}
      className={`site-nav fixed top-0 inset-x-0 z-40 border-b backdrop-blur-md transition-all duration-300 ${surface} ${
        visible ? "translate-y-0 opacity-100" : "-translate-y-full opacity-0 pointer-events-none invisible"
      }`}
    >
      <div className={`${column} mx-auto h-12 flex items-center justify-between gap-3 sm:gap-4`}>
        <a
          href={home || "#top"}
          tabIndex={tab}
          className={`font-serif lowercase tracking-widest text-lg leading-none whitespace-nowrap ${wordmark}`}
        >
          trevor kwan
        </a>
        <div className="flex items-center gap-3 sm:gap-6 text-[13px] sm:text-sm whitespace-nowrap">
          {sections.map((id) => (
            <a
              key={id}
              href={`${home}#${id}`}
              tabIndex={tab}
              aria-current={here === id ? "location" : undefined}
              className={link(here === id)}
            >
              {id}
            </a>
          ))}
          <a
            href="/photography/"
            tabIndex={tab}
            aria-current={current === "photographs" ? "page" : undefined}
            className={link(current === "photographs")}
          >
            {/* The full word does not fit beside the wordmark on a phone. */}
            <span className="sm:hidden">photos</span>
            <span className="hidden sm:inline">photographs</span>
          </a>
        </div>
      </div>
    </nav>
  );
}

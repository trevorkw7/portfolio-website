"use client";

import Link from "next/link";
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
 */
export function SiteNav({ pinned = false, home = "", current }: Props) {
  const [scrolled, setScrolled] = useState(false);
  const visible = pinned || scrolled;

  useEffect(() => {
    if (pinned) return;
    const onScroll = () => setScrolled(window.scrollY > window.innerHeight * 0.85);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [pinned]);

  const surface =
    'bg-white/85 border-gray-200 text-gray-600 dark:bg-black/80 dark:border-gray-800 dark:text-gray-300';
  const wordmark = 'text-gray-900 dark:text-white';
  const hover = 'hover:text-gray-900 dark:hover:text-white';
  const column = "max-w-[1200px] px-[clamp(20px,5vw,48px)]";
  const tab = visible ? 0 : -1;

  return (
    <nav
      aria-label="Site"
      aria-hidden={!visible}
      className={`fixed top-0 inset-x-0 z-40 border-b backdrop-blur-md transition-all duration-300 ${surface} ${
        visible ? "translate-y-0 opacity-100" : "-translate-y-full opacity-0 pointer-events-none"
      }`}
    >
      <div className={`${column} mx-auto h-12 flex items-center justify-between gap-3 sm:gap-4`}>
        {home ? (
          <Link
            href={home}
            tabIndex={tab}
            className={`font-serif lowercase tracking-widest text-lg leading-none whitespace-nowrap ${wordmark}`}
          >
            trevor kwan
          </Link>
        ) : (
          <a
            href="#top"
            tabIndex={tab}
            className={`font-serif lowercase tracking-widest text-lg leading-none whitespace-nowrap ${wordmark}`}
          >
            trevor kwan
          </a>
        )}
        <div className="flex items-center gap-3 sm:gap-6 text-[13px] sm:text-sm whitespace-nowrap">
          {sections.map((id) => (
            <a
              key={id}
              href={`${home}#${id}`}
              tabIndex={tab}
              className={`transition-colors ${hover}`}
            >
              {id}
            </a>
          ))}
          <Link
            href="/photography/"
            tabIndex={tab}
            aria-current={current === "photographs" ? "page" : undefined}
            className={`transition-colors ${hover} ${
              current === "photographs"
                ? `${wordmark} underline underline-offset-[6px] decoration-1 decoration-current`
                : ""
            }`}
          >
            {/* The full word does not fit beside the wordmark on a phone. */}
            <span className="sm:hidden">photos</span>
            <span className="hidden sm:inline">photographs</span>
          </Link>
        </div>
      </div>
    </nav>
  );
}

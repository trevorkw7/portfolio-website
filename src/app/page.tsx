"use client";

import React, { useRef } from "react";

import { AnimatedBackground, MouseTrail } from "@/components/animations";
import {
  About,
  Education,
  Experience,
  Projects,
  Research,
  Skills,
} from "@/components/sections";
import { LivingFavicon, PageExit, SiteNav } from "@/components/ui";
import { useTheme } from "@/hooks/useTheme";

export default function Home() {
  const { theme, setTheme } = useTheme();
  const aboutRef = useRef<HTMLElement>(null);

  // Colours come from CSS keyed on <html data-theme>, which is set before the
  // first paint; the hero entrance is CSS too, so nothing here waits for
  // JavaScript before it can be seen.
  const ink = "text-gray-900 dark:text-white";

  // Leaving the hero for a section: fade the trail, then glide there, as the
  // enter button does. The href stays, so the link works without JavaScript.
  const toSection = (id: string) => (e: React.MouseEvent) => {
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    window.clearMouseTrail?.();
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: calm ? "auto" : "smooth" });
    history.replaceState(null, "", `#${id}`);
  };

  return (
    <div className={`font-sans ${ink}`}>
      <LivingFavicon />
      <PageExit />
      <SiteNav />
      <section id="top" className="relative h-screen w-full overflow-hidden">
        <AnimatedBackground />
        <MouseTrail mode={theme} />
        <div className="relative z-20 flex flex-col items-center justify-center h-full text-center px-6">
          <h1 className="hero-in text-5xl md:text-6xl font-serif lowercase tracking-widest drop-shadow-lg">
            trevor kwan
          </h1>
          {/* The three words are the three places the site goes, the same as
              the nav. Plain at rest; the rule appears on hover or focus. On a
              phone they stand one to a line, with no dots between them. */}
          <p
            className="fade-in mt-5 sm:mt-4 text-[17px] sm:text-lg leading-8 sm:leading-7 drop-shadow-sm"
            style={{ animationDelay: "0.2s" }}
          >
            <a href="#experience" className="hero-link block sm:inline" onClick={toSection("experience")}>
              software engineer
            </a>
            <span className="hidden sm:inline">{" · "}</span>
            <a href="#research" className="hero-link block sm:inline" onClick={toSection("research")}>
              robotics researcher
            </a>
            <span className="hidden sm:inline">{" · "}</span>
            <a href="/photography/" className="hero-link block sm:inline">
              photographer
            </a>
          </p>
          {/* A utility, so on a phone it sits in the corner, out of the column. */}
          <button
            type="button"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            className="fade-in mt-2 text-sm cursor-pointer max-sm:absolute max-sm:top-5 max-sm:right-5 max-sm:mt-0 max-sm:opacity-70"
            style={{ animationDelay: "0.4s" }}
            aria-label="Switch between dark and light theme"
          >
            {/* Both labels are in the HTML; CSS shows the one for the active
                theme, so the label is right before React hydrates. */}
            <span className="animate-pulse inline-block">
              <span className="hidden dark:inline">[dark]</span>
              <span className="dark:hidden">[light]</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              window.clearMouseTrail?.();
              aboutRef.current?.scrollIntoView({ behavior: "smooth" });
            }}
            className="pop-in enter-btn mt-10 px-8 py-2 bg-transparent border rounded-full border-black dark:border-white"
            style={{ animationDelay: "0.3s" }}
          >
            enter
          </button>
          <a
            href="/research/llm-robot-interface/"
            className="fade-in mt-10 sm:mt-8 max-w-[17rem] sm:max-w-xs text-[13px] sm:text-sm text-balance underline underline-offset-4 decoration-1 opacity-70 sm:opacity-80 hover:opacity-100"
            style={{ animationDelay: "0.6s" }}
          >
            new: a field study on how LLMs should control a robot arm
          </a>
        </div>
      </section>
      <main ref={aboutRef}>
        <div id="about" className="scroll-mt-12">
          <About />
        </div>
        <Education />
        <div id="experience" className="scroll-mt-12">
          <Experience />
        </div>
        <Projects />
        <div id="research" className="scroll-mt-12">
          <Research />
        </div>
        <Skills />
      </main>
    </div>
  );
}

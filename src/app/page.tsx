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
          {/* On a phone this is the desktop arrangement, smaller: the same
              one line of roles under the name, sized to fit the screen, and
              everything else in the same proportion to it. */}
          <h1
            data-scribble-quiet
            className="hero-in text-[clamp(2.375rem,11.2vw,3rem)] leading-none md:text-6xl md:leading-none font-serif lowercase tracking-widest drop-shadow-lg"
          >
            trevor kwan
          </h1>
          {/* The three words are the three places the site goes, the same as
              the nav. Plain at rest; the rule appears on hover or focus. */}
          <p
            data-scribble-quiet
            className="fade-in mt-3.5 sm:mt-4 text-[clamp(11px,3.4vw,18px)] whitespace-nowrap drop-shadow-sm"
            style={{ animationDelay: "0.2s" }}
          >
            <a href="#experience" className="hero-link" onClick={toSection("experience")}>
              software engineer
            </a>
            {" · "}
            <a href="#research" className="hero-link" onClick={toSection("research")}>
              robotics researcher
            </a>
            {" · "}
            <a href="/photography/" className="hero-link">
              photographer
            </a>
          </p>
          <button
            type="button"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            className="fade-in mt-2 text-xs sm:text-sm cursor-pointer"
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
            data-scribble-quiet
            className="pop-in enter-btn mt-8 sm:mt-10 px-7 sm:px-8 py-1.5 sm:py-2 text-sm sm:text-base bg-transparent border rounded-full border-black dark:border-white"
            style={{ animationDelay: "0.3s" }}
          >
            enter
          </button>
          <a
            href="/research/llm-robot-interface/"
            data-scribble-quiet
            className="fade-in mt-7 sm:mt-8 max-w-[15rem] sm:max-w-xs text-xs sm:text-sm text-balance underline underline-offset-4 decoration-1 opacity-80 hover:opacity-100"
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

"use client";

import { useEffect, useRef } from "react";

import { Figure, ink, type Rect } from "./scribble";

/*
 * The hero's scribble.
 *
 * Left alone, a pen draws: one unbroken hairline that wanders beside the
 * name for a few seconds, rests, fades, and begins again somewhere else as
 * something else (the pen itself is in ./scribble). With a mouse, the line
 * follows the cursor instead, in straight strokes of at least 45px, as it
 * always has. It fades when "enter" is pressed and on a theme change.
 *
 * How it is put on the screen:
 * - The canvas is one pixel per CSS pixel and the line is not antialiased,
 *   so the screen scales it up into a stepped, plotter-like grain.
 * - The finished part of the line is redrawn every frame on a slow swell, so
 *   it sways, and that grain crawls with it. Thirty frames a second: the
 *   motion is slow, and it halves the work.
 * - Only the rectangle the line occupies is cleared and repainted.
 * - Fading is the canvas's opacity, which costs nothing to animate.
 * - It stops completely while the hero is off screen or the tab is hidden,
 *   and it does not draw by itself for anyone who prefers reduced motion.
 */

const MIN_LENGTH = 45; // px, mouse strokes
const START_DELAY_MS = 3000;
const REST_MS = 1300; // blank paper between figures
const HOLD_MS = 2600; // a finished figure stays this long
const IDLE_AFTER_MOUSE_MS = 2000;
const LONG_SESSION_MS = 10000;
const FADE_MS = 450;
const SLOW_FADE_MS = 900;
const FAST_FADE_MS = 160;
const FRAME_MS = 1000 / 30;
const SWAY = 2.6; // px
const REACH = 0.47; // see ink(): below 0.5, near-level strokes break into dashes
const INK_DARK = 0xffeeeeee; // on the dark theme (ABGR)
const INK_LIGHT = 0xff333333;

interface MouseTrailProps {
  mode: "dark" | "light";
}

declare global {
  interface Window {
    clearMouseTrail?: () => void;
  }
}

export function MouseTrail({ mode }: MouseTrailProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const modeRef = useRef(mode);
  const restartRef = useRef<(delay: number) => void>(() => {});
  const fadeRef = useRef<(ms: number, after?: () => void) => void>(() => {});

  // Theme change: fade the current line, then start again in the new colour.
  useEffect(() => {
    if (modeRef.current === mode) return;
    modeRef.current = mode;
    fadeRef.current(FAST_FADE_MS, () => restartRef.current(800));
  }, [mode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const amp = reduced ? 0 : SWAY;
    let w = 0;
    let h = 0;
    let image: ImageData | null = null;
    let pixels: Uint32Array | null = null;
    const box = new Int32Array(4);
    const painted = new Int32Array([0, 0, -1, -1]); // what is on the canvas now

    let figure: Figure | null = null; // the pen's line
    let drawing = false; // the pen is still moving
    let handX: number[] = []; // the mouse's line; NaN lifts the pen
    let handY: number[] = [];
    let prev: { x: number; y: number } | null = null;

    let timer = 0;
    let frame = 0;
    let lastFrame = 0;
    let visible = true;
    let mouseActive = false;
    let lastMouse = 0;
    let mouseSince = 0;
    let fade: { from: number; start: number; ms: number; after?: () => void } | null = null;

    const hasLine = () => handX.length > 0 || (figure !== null && figure.xs.length > 1);

    const paint = (seconds: number) => {
      if (!image || !pixels) return;
      // Wipe what was painted last time, ink the line where it is now, and
      // send the canvas the one rectangle that covers both.
      let x0 = painted[0];
      let y0 = painted[1];
      let x1 = painted[2];
      let y1 = painted[3];
      let y = 0;
      for (y = y0; y <= y1; y++) pixels.fill(0, y * w + x0, y * w + x1 + 1);
      painted[2] = -1;
      const color = modeRef.current === "dark" ? INK_DARK : INK_LIGHT;
      const lines: [number[], number[]][] = [];
      if (figure) lines.push([figure.xs, figure.ys]);
      if (handX.length) lines.push([handX, handY]);
      for (const [xs, ys] of lines) {
        ink(pixels, w, h, xs, ys, xs.length, seconds, amp, color, REACH, box);
        if (box[2] < box[0]) continue;
        if (painted[2] < 0) painted.set(box);
        else {
          painted[0] = Math.min(painted[0], box[0]);
          painted[1] = Math.min(painted[1], box[1]);
          painted[2] = Math.max(painted[2], box[2]);
          painted[3] = Math.max(painted[3], box[3]);
        }
      }
      if (painted[2] >= 0) {
        if (x1 < 0) {
          x0 = painted[0];
          y0 = painted[1];
          x1 = painted[2];
          y1 = painted[3];
        } else {
          x0 = Math.min(x0, painted[0]);
          y0 = Math.min(y0, painted[1]);
          x1 = Math.max(x1, painted[2]);
          y1 = Math.max(y1, painted[3]);
        }
      }
      if (x1 >= x0) ctx.putImageData(image, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    };

    const stopLoop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };

    const clearNow = () => {
      stopLoop();
      figure = null;
      drawing = false;
      handX = [];
      handY = [];
      prev = null;
      fade = null;
      paint(0);
      canvas.style.opacity = "1";
    };

    const step = (now: number) => {
      frame = requestAnimationFrame(step);
      if (now - lastFrame < FRAME_MS - 4) return;
      const dt = Math.min(0.1, (now - lastFrame) / 1000);
      lastFrame = now;

      if (drawing && figure) {
        figure.advance(dt);
        if (figure.done) {
          drawing = false;
          schedule(HOLD_MS);
        }
      }
      if (fade) {
        const left = fade.from * (1 - (now - fade.start) / fade.ms);
        if (left <= 0) {
          const after = fade.after;
          clearNow();
          after?.();
          return;
        }
        canvas.style.opacity = left.toFixed(3);
      }
      paint(now / 1000);
    };

    const startLoop = () => {
      if (frame || reduced) return;
      lastFrame = performance.now();
      frame = requestAnimationFrame(step);
    };

    const fadeOut = (ms: number, after?: () => void) => {
      window.clearTimeout(timer);
      timer = 0;
      drawing = false;
      if (!hasLine() || reduced) {
        clearNow();
        after?.();
        return;
      }
      fade = { from: Number(canvas.style.opacity || 1), start: performance.now(), ms, after };
      startLoop();
    };
    fadeRef.current = fadeOut;

    // Where the words are, so the pen can keep mostly clear of them.
    const quiet = (): Rect[] => {
      const frameRect = canvas.getBoundingClientRect();
      const out: Rect[] = [];
      canvas.parentElement?.querySelectorAll("[data-scribble-quiet]").forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width) out.push({ x: r.left - frameRect.left - 12, y: r.top - frameRect.top - 10, w: r.width + 24, h: r.height + 20 });
      });
      return out;
    };

    const begin = () => {
      if (!visible || reduced || mouseActive || !w || !h) return;
      clearNow();
      figure = new Figure((Math.random() * 4294967296) >>> 0, { w, h, quiet: quiet() });
      drawing = true;
      startLoop();
    };

    // The single timer. What it means depends on where things stand: the
    // mouse may have stopped, a finished figure may have been looked at long
    // enough, or the paper is blank and it is time to draw.
    const tick = () => {
      timer = 0;
      const now = performance.now();
      if (fade) return;
      if (mouseActive) {
        if (now - lastMouse < IDLE_AFTER_MOUSE_MS) return schedule(IDLE_AFTER_MOUSE_MS - (now - lastMouse));
        mouseActive = false;
        return fadeOut(now - mouseSince >= LONG_SESSION_MS ? FADE_MS : SLOW_FADE_MS, () => schedule(REST_MS));
      }
      if (hasLine()) return fadeOut(SLOW_FADE_MS, () => schedule(REST_MS));
      begin();
    };

    const schedule = (delay: number) => {
      window.clearTimeout(timer);
      timer = 0;
      if (!visible || reduced) return;
      timer = window.setTimeout(tick, delay);
    };
    restartRef.current = schedule;

    // Try to add a mouse stroke from the previous point to (x, y).
    const stroke = (x: number, y: number) => {
      if (!prev) {
        prev = { x, y };
        return;
      }
      if (Math.hypot(x - prev.x, y - prev.y) <= MIN_LENGTH) return;
      if (!handX.length || handX[handX.length - 1] !== handX[handX.length - 1]) {
        handX.push(prev.x);
        handY.push(prev.y);
      }
      handX.push(x);
      handY.push(y);
      prev = { x, y };
      if (fade) {
        fade = null;
        canvas.style.opacity = "1";
      }
      if (reduced) paint(0);
      else startLoop();
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || !visible) return;
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (y < 0 || y > h) return;
      const now = performance.now();
      if (!mouseActive) {
        // The pen puts down where it is; whatever it drew stays on the paper.
        mouseActive = true;
        mouseSince = now;
        if (fade) clearNow(); // a figure already on its way out goes at once
        drawing = false;
        prev = null;
        if (handX.length) {
          handX.push(NaN);
          handY.push(NaN);
        }
        window.clearTimeout(timer);
        timer = 0;
      }
      lastMouse = now;
      stroke(x, y);
      // One pending check for "mouse has stopped", not one timer per event.
      if (!timer && !reduced) timer = window.setTimeout(tick, IDLE_AFTER_MOUSE_MS);
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const nw = Math.round(rect.width);
      const nh = Math.round(rect.height);
      if (!nw || !nh || (nw === w && nh === h)) return;
      const reflow = nw !== w && w !== 0;
      w = nw;
      h = nh;
      canvas.width = w;
      canvas.height = h;
      image = ctx.createImageData(w, h);
      pixels = new Uint32Array(image.data.buffer);
      painted[2] = -1;
      // A new width moves the words, so what was drawn no longer fits them.
      if (reflow) {
        clearNow();
        schedule(REST_MS);
      } else if (hasLine()) paint(performance.now() / 1000);
    };

    const setVisible = (v: boolean) => {
      if (v === visible) return;
      visible = v;
      window.clearTimeout(timer);
      timer = 0;
      if (!v) {
        mouseActive = false;
        clearNow();
      } else schedule(1000);
    };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    io.observe(canvas);
    const onVis = () => setVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.clearMouseTrail = () => fadeOut(FADE_MS, () => schedule(REST_MS));

    resize();
    schedule(START_DELAY_MS);

    return () => {
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pointermove", onMove);
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      delete window.clearMouseTrail;
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none z-10"
    />
  );
}

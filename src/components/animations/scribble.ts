/*
 * The pen behind the hero's idle scribble.
 *
 * It used to be a random point every 600ms joined to the last by a straight
 * line. This is a pen instead: it has a position, a heading and a curvature,
 * it moves all the time, and what it draws is one unbroken hairline.
 *
 * What makes a line read as drawn by a hand and not by a random number:
 *
 * - Momentum. The pen never jumps. Randomness chooses the next gesture, not
 *   the next point, and each gesture starts from where and how the last ended.
 * - A small vocabulary, mixed. Long bowed strokes, straight chords with crisp
 *   corners, tight hairpins, leaves traced two or three times over, little
 *   curls, a few hatch marks. A figure leans angular or fluid, never both
 *   equally, so no two look alike and none looks like noise.
 * - Curvature that eases. Inside a stroke the curvature changes gradually
 *   along its length (a clothoid, the curve a wrist makes), so arcs flow into
 *   one another. Corners are the exception and are exact.
 * - Speed that follows shape. A hand is quick on the straight and slow in the
 *   bend (speed falls with the cube root of curvature), stops for an instant
 *   at a corner and now and then hesitates before the next thought.
 * - A place to be. Each figure keeps to a loose territory beside the name. It
 *   is not fenced in: several candidate gestures are imagined ahead and the
 *   one that strays least is taken, which looks like intent.
 *
 * Nothing here touches the DOM. The same seed always gives the same figure.
 */

export type Rect = { x: number; y: number; w: number; h: number };

export type Field = {
  w: number;
  h: number;
  /** Places the pen may cross but should not dwell in: the name, the links. */
  quiet?: Rect[];
};

/** A stretch of pen travel: `len` px while curvature eases from k0 to k1, then a corner and a rest. */
type Seg = { len: number; k0: number; k1: number; turn: number; pause: number };

const TAU = Math.PI * 2;
const V_MAX = 600; // px/s on the straight, at full size
const V_MIN = 185;
const K_EASY = 1 / 150; // curvature below which the pen is at full speed
const SPACING = 2.2; // px between recorded points

/** Small seeded generator (mulberry32). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ease = (t: number) => t * t * (3 - 2 * t);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export class Figure {
  /** The line so far. A NaN in xs lifts the pen. */
  readonly xs: number[] = [];
  readonly ys: number[] = [];
  done = false;

  private rnd: () => number;
  private u: number; // size of everything, relative to a desktop hero
  private cx: number;
  private cy: number;
  private rx: number;
  private ry: number;
  private fluid: number; // 0 angular .. 1 fluid
  private tempo: number;
  private budget: number;

  private x: number;
  private y: number;
  private th: number;
  private k = 0;
  private v = 0;
  private queue: Seg[] = [];
  private cur: Seg | null = null;
  private into = 0;
  private rest = 0;
  private travelled = 0;
  private sinceMark = 0;
  private ending = false;
  private tail = 0;
  private field: Field;
  private seen = new Set<number>(); // coarse cells the line has been through
  private last = ""; // the gesture just made
  private loops = 0; // round things drawn so far: a few are charming, many are bubbles
  private kind = "";

  constructor(seed: number, field: Field) {
    this.field = field;
    const r = (this.rnd = seeded(seed));
    const { w, h } = field;
    this.u = clamp(Math.min(w, h) / 820, 0.62, 1.1);

    // Where this figure lives: off to one side of the name on a wide screen,
    // above or below it on a tall one.
    const tall = h > w * 1.15;
    const a = tall
      ? (r() < 0.6 ? -1 : 1) * (Math.PI / 2) + (r() - 0.5) * 0.9
      : (r() < 0.5 ? 0 : Math.PI) + (r() - 0.5) * 1.5;
    this.cx = w / 2 + Math.cos(a) * w * (tall ? 0.1 : 0.27);
    this.cy = h / 2 + Math.sin(a) * h * (tall ? (Math.sin(a) < 0 ? 0.28 : 0.31) : 0.2);
    this.rx = clamp(w * (tall ? 0.36 : 0.19), 110, 360);
    this.ry = clamp(h * (tall ? 0.15 : 0.3), 100, 300);

    this.fluid = r();
    this.tempo = 0.88 + r() * 0.26;
    // Enough line to fill the territory without knotting it.
    this.budget = (this.rx + this.ry) * (3.5 + r() * 1.7);

    // Start inside the territory, heading roughly around its centre.
    const b = r() * TAU;
    const d = 0.25 + r() * 0.4;
    this.x = this.cx + Math.cos(b) * this.rx * d;
    this.y = this.cy + Math.sin(b) * this.ry * d;
    this.th = b + (r() < 0.5 ? 1 : -1) * (Math.PI / 2) + (r() - 0.5) * 1.2;
    this.mark();
  }

  /** Move the pen forward by dt seconds. */
  advance(dt: number) {
    let left = Math.min(dt, 0.1);
    while (left > 0 && !this.done) {
      if (this.rest > 0) {
        const wait = Math.min(this.rest, left);
        this.rest -= wait;
        left -= wait;
        continue;
      }
      if (!this.cur) {
        if (!this.queue.length) this.plan();
        this.cur = this.queue.shift() ?? null;
        this.into = 0;
        if (!this.cur) {
          this.done = true;
          break;
        }
      }
      const seg = this.cur;
      const step = Math.min(left, 1 / 240);
      left -= step;

      const k = seg.k0 + (seg.k1 - seg.k0) * ease(Math.min(1, this.into / seg.len));
      let want = V_MAX * Math.cbrt(K_EASY / Math.max(Math.abs(k) / this.u, K_EASY));
      want = Math.max(V_MIN, want) * this.u * this.tempo;
      // The line breathes: a little faster, a little slower, never even.
      want *= 1 + 0.16 * Math.sin(this.travelled / (70 * this.u));
      // The last stroke runs out of ink instead of stopping dead.
      if (this.ending && !this.queue.length) want *= clamp((seg.len - this.into) / (this.tail * 0.6), 0.12, 1);
      this.v += (want - this.v) * Math.min(1, step / 0.085);

      const ds = Math.min(this.v * step, seg.len - this.into + 1e-6);
      this.th += k * ds;
      this.x += Math.cos(this.th) * ds;
      this.y += Math.sin(this.th) * ds;
      this.k = k;
      this.into += ds;
      this.travelled += ds;
      this.sinceMark += ds;
      if (this.sinceMark >= SPACING) this.mark();

      if (this.into >= seg.len) {
        if (seg.turn) {
          this.mark(); // a corner is a point of the line, exactly
          this.th += seg.turn;
          this.v *= 0.2;
          this.k = 0;
        }
        this.rest = seg.pause;
        this.cur = null;
        if (this.ending && !this.queue.length) {
          this.mark();
          this.done = true;
        }
      }
    }
  }

  private mark() {
    this.xs.push(this.x);
    this.ys.push(this.y);
    this.sinceMark = 0;
    this.seen.add(this.cell(this.x, this.y));
  }

  private cell(x: number, y: number) {
    const size = 26 * this.u;
    return Math.floor(x / size) * 4096 + Math.floor(y / size);
  }

  // ── choosing what to draw next ──────────────────────────────────────────

  private plan() {
    if (this.ending) return;
    if (this.travelled >= this.budget) {
      this.ending = true;
      this.tail = (60 + this.rnd() * 110) * this.u;
      const s = this.k >= 0 ? 1 : -1;
      this.queue.push({ len: this.tail, k0: this.k, k1: (s * (this.rnd() < 0.5 ? 1 : -1)) / ((90 + this.rnd() * 260) * this.u), turn: 0, pause: 0 });
      return;
    }
    let best: Seg[] = [];
    let bestKind = "";
    let bestScore = Infinity;
    let i = 0;
    for (i = 0; i < 7; i++) {
      const cand = this.gesture();
      const score = this.judge(cand) + this.rnd() * 0.25;
      if (score < bestScore) {
        bestScore = score;
        best = cand;
        bestKind = this.kind;
      }
    }
    this.last = bestKind;
    if (bestKind === "hook" || bestKind === "curl") this.loops++;
    // Now and then the pen stops to think before going on.
    if (this.rnd() < 0.18) best[best.length - 1].pause += 0.1 + this.rnd() * 0.25;
    this.queue.push(...best);
  }

  /** How far a candidate strays: lower is better. Walks it without drawing. */
  private judge(segs: Seg[]): number {
    const { w, h, quiet } = this.field;
    let x = this.x;
    let y = this.y;
    let th = this.th;
    let score = 0;
    let n = 0;
    let i = 0;
    let j = 0;
    let q = 0;
    for (i = 0; i < segs.length; i++) {
      const s = segs[i];
      const steps = Math.max(1, Math.ceil(s.len / 4));
      const ds = s.len / steps;
      for (j = 0; j < steps; j++) {
        const k = s.k0 + (s.k1 - s.k0) * ease((j + 0.5) / steps);
        th += k * ds;
        x += Math.cos(th) * ds;
        y += Math.sin(th) * ds;
        const ex = (x - this.cx) / this.rx;
        const ey = (y - this.cy) / this.ry;
        const e = ex * ex + ey * ey;
        if (e > 1) score += (e - 1) * (e - 1) * 3;
        if (x < 14 || y < 14 || x > w - 14 || y > h - 14) score += 40;
        // Fresh paper is a little more inviting than paper already drawn on.
        if (this.seen.has(this.cell(x, y))) score += 0.3;
        if (quiet) {
          for (q = 0; q < quiet.length; q++) {
            const r = quiet[q];
            if (x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) score += 0.8;
          }
        }
        n++;
      }
      th += s.turn;
    }
    // Ending far out and still heading out is how a line gets lost.
    const ox = (x - this.cx) / this.rx;
    const oy = (y - this.cy) / this.ry;
    const far = Math.hypot(ox, oy);
    if (far > 0.55) score += Math.max(0, (Math.cos(th) * ox + Math.sin(th) * oy) / far) * far * 2.2 * Math.max(1, n / 12);
    return score / Math.max(1, Math.sqrt(n));
  }

  private gesture(): Seg[] {
    const r = this.rnd;
    const f = this.fluid;
    const u = this.u;
    // Leaning: an angular figure is mostly chords and hatching, a fluid one
    // mostly sweeps, leaves and curls. Every figure gets some of each.
    const weights: [string, number][] = [
      ["sweep", 0.24 + 0.34 * f],
      ["stem", 0.13],
      ["chords", 0.44 - 0.3 * f],
      ["hook", 0.15],
      ["leaf", 0.04 + 0.08 * f],
      ["curl", 0.01 + 0.04 * f],
      ["hatch", 0.045 - 0.03 * f],
      ["wave", 0.03 + 0.03 * f],
    ];
    let total = 0;
    let i = 0;
    for (i = 0; i < weights.length; i++) {
      const name = weights[i][0];
      // Never the same trick twice running, and round things are rationed.
      if (name === this.last && name !== "sweep") weights[i][1] *= 0.25;
      if (name === "hook" || name === "curl") {
        if (this.last === "hook" || this.last === "curl") weights[i][1] *= 0.15;
        weights[i][1] *= name === "curl" && this.loops >= 2 ? 0 : 1 / (1 + this.loops * 0.5);
      }
      total += weights[i][1];
    }
    let pick = r() * total;
    let kind = "sweep";
    for (i = 0; i < weights.length; i++) {
      pick -= weights[i][1];
      if (pick <= 0) {
        kind = weights[i][0];
        break;
      }
    }
    this.kind = kind;

    const k = this.k;
    // After a bend one way the hand likes to bend back: that is an S.
    const s = Math.abs(k) > 1 / 400 && r() < 0.62 ? -Math.sign(k) : r() < 0.5 ? 1 : -1;
    const seg = (len: number, k0: number, k1: number, turn = 0, pause = 0): Seg => ({ len, k0, k1, turn, pause });
    const deg = Math.PI / 180;

    switch (kind) {
      case "stem": {
        return [seg((130 + r() * 200) * u, k, s / ((380 + r() * 900) * u))];
      }
      case "chords": {
        const out: Seg[] = [];
        const n = 2 + Math.floor(r() * 3);
        const zig = r() < 0.6;
        let dir = s;
        for (i = 0; i < n; i++) {
          const bow = (r() - 0.5) / (500 * u);
          const len = (28 + r() * r() * 110) * u;
          const turn = (42 + r() * 88) * deg;
          if (r() < 0.2 + 0.45 * f) {
            // A corner taken without lifting: a very small arc, not a point.
            const R = (2.5 + r() * 5) * u;
            out.push(seg(len, i ? bow : k * 0.3, bow), seg(turn * R, dir / R, dir / R));
          } else {
            out.push(seg(len, i ? bow : k * 0.3, bow, dir * turn, 0.02 + r() * 0.045));
          }
          if (zig) dir = -dir;
        }
        return out;
      }
      case "hook": {
        // A hairpin: it tightens going in and lets go coming out, so it is a
        // teardrop and never a circle.
        const R = (5 + r() * 9) * u;
        const R2 = R * (1.6 + r() * 1.4);
        const turn = (90 + r() * 50) * deg;
        return [
          seg((10 + r() * 10) * u, k, s / R2),
          seg((turn * (R + R2)) / 2, s / R2, s / R),
          seg(R * 1.2, s / R, 0),
          seg((20 + r() * 40) * u, 0, r() < 0.4 ? -s / ((40 + r() * 120) * u) : s / ((160 + r() * 300) * u)),
        ];
      }
      case "leaf": {
        // Two arcs that meet in a point at each end, gone over again a little off.
        const out: Seg[] = [];
        const long = (60 + r() * 100) * u;
        const open = (52 + r() * 46) * deg;
        const laps = 2 + (r() < 0.45 ? 1 : 0);
        for (i = 0; i < laps * 2; i++) {
          const a = open * (0.9 + r() * 0.2);
          const R = (long * (0.92 + r() * 0.16)) / (2 * Math.sin(a / 2));
          const last = i === laps * 2 - 1;
          out.push(seg(a * R, s / R, s / R, last ? 0 : s * (Math.PI - a) + (r() - 0.5) * 0.16, last ? 0 : 0.03 + r() * 0.04));
        }
        return out;
      }
      case "curl": {
        // A pigtail: the loop opens as it goes round, so it never closes on itself.
        const R = (5 + r() * 6) * u;
        const R2 = R * (1.5 + r() * 0.9);
        const round = (0.85 + r() * 0.35) * TAU;
        return [
          seg((8 + r() * 8) * u, k, s / R),
          seg((round * (R + R2)) / 2, s / R, s / R2),
          seg((16 + r() * 22) * u, s / R2, s / ((120 + r() * 200) * u)),
        ];
      }
      case "hatch": {
        // Feather strokes: out and back, each a little shorter than the last.
        const out: Seg[] = [];
        const n = 4 + Math.floor(r() * 5);
        let len = (26 + r() * 30) * u;
        let dir = s;
        for (i = 0; i < n; i++) {
          out.push(seg(len * (0.8 + r() * 0.4), 0, (r() - 0.5) / (200 * u), dir * (156 + r() * 16) * deg, 0.02 + r() * 0.03));
          len *= 0.86 + r() * 0.1;
          dir = -dir;
        }
        return out;
      }
      case "wave": {
        const out: Seg[] = [];
        const n = 3 + Math.floor(r() * 4);
        let dir = s;
        let prev = k;
        for (i = 0; i < n; i++) {
          const R = (11 + r() * 20) * u;
          out.push(seg((16 + r() * 16) * u, prev, dir / R));
          prev = dir / R;
          dir = -dir;
        }
        return out;
      }
      default: {
        return [seg((90 + r() * 180) * u, k, s / ((80 + r() * r() * 300) * u))];
      }
    }
  }
}

/*
 * The drawn line is never quite still. The whole sheet drifts on a slow,
 * smooth swell, a few pixels over several seconds, so neighbouring points
 * move together and the drawing sways rather than shivers.
 */
export function sway(x: number, y: number, t: number, amp: number, out: Float32Array) {
  out[0] = x + amp * (Math.sin(x * 0.0149 + y * 0.0061 + t * 0.57 + 0.7) + 0.5 * Math.sin(x * 0.0271 - y * 0.0193 - t * 0.9 + 2.1));
  out[1] = y + amp * (Math.cos(x * 0.0083 - y * 0.0157 + t * 0.49 + 4.2) + 0.5 * Math.sin(x * 0.0229 + y * 0.0253 + t * 0.83 + 5.6));
}

/*
 * Ink. The line is one pixel wide on a canvas at CSS resolution, and a pixel
 * is either inked or not: no antialiasing. Scaled up by the screen it has the
 * stepped, slightly broken grain of a plotter line, and because the sheet is
 * always drifting, the steps crawl. `reach` is how near the true line must
 * pass to a pixel's centre to ink it: at 0.5 the line is unbroken; a little
 * less, and strokes that run almost level or almost upright break into
 * dashes, as a too-thin line does.
 *
 * Draws into `buf` (bw x bh, one Uint32 per pixel) and returns the inked
 * bounds in `box` as [x0, y0, x1, y1] (inclusive), or x1 < x0 if empty.
 */
export function ink(
  buf: Uint32Array,
  bw: number,
  bh: number,
  xs: ArrayLike<number>,
  ys: ArrayLike<number>,
  n: number,
  t: number,
  amp: number,
  color: number,
  reach: number,
  box: Int32Array,
) {
  let x0 = bw;
  let y0 = bh;
  let x1 = -1;
  let y1 = -1;
  const p = new Float32Array(2);
  let ax = NaN;
  let ay = NaN;
  let i = 0;
  let c = 0;
  for (i = 0; i < n; i++) {
    if (xs[i] !== xs[i]) {
      ax = NaN;
      continue;
    }
    if (amp) sway(xs[i], ys[i], t, amp, p);
    else {
      p[0] = xs[i];
      p[1] = ys[i];
    }
    const bx = p[0];
    const by = p[1];
    if (ax === ax) {
      const dx = bx - ax;
      const dy = by - ay;
      if (Math.abs(dx) >= Math.abs(dy)) {
        // Mostly sideways: one pixel per column.
        const from = Math.min(ax, bx);
        const to = Math.max(ax, bx);
        for (c = Math.ceil(from - 0.5); c + 0.5 < to; c++) {
          const y = ay + ((c + 0.5 - ax) / dx) * dy;
          const row = Math.floor(y);
          if (Math.abs(y - row - 0.5) > reach) continue;
          if (c < 0 || row < 0 || c >= bw || row >= bh) continue;
          buf[row * bw + c] = color;
          if (c < x0) x0 = c;
          if (c > x1) x1 = c;
          if (row < y0) y0 = row;
          if (row > y1) y1 = row;
        }
      } else {
        const from = Math.min(ay, by);
        const to = Math.max(ay, by);
        for (c = Math.ceil(from - 0.5); c + 0.5 < to; c++) {
          const x = ax + ((c + 0.5 - ay) / dy) * dx;
          const col = Math.floor(x);
          if (Math.abs(x - col - 0.5) > reach) continue;
          if (col < 0 || c < 0 || col >= bw || c >= bh) continue;
          buf[c * bw + col] = color;
          if (col < x0) x0 = col;
          if (col > x1) x1 = col;
          if (c < y0) y0 = c;
          if (c > y1) y1 = c;
        }
      }
    }
    ax = bx;
    ay = by;
  }
  box[0] = x0;
  box[1] = y0;
  box[2] = x1;
  box[3] = y1;
}

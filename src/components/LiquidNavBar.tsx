// LiquidNavBar — the merged navbar the owner asked for (2026-12-05):
// Crest's travelling-marker mechanics carrying Nimbus "Waterline" blue
// water. A canvas inside a frosted glass pill draws ONE body of water:
// a drop rides under the active icon; pick another tab and the drop runs
// to it — stretching with speed, necking a thinning tail out behind it,
// then merging back and wobbling (jelly) as it settles.
//
// Z-ORDER IS THE FIX: the canvas layer sits UNDER the icon layer and is
// clipped to the pill, so the water passes BEHIND the icons and can never
// paint over them. There is no flood fill any more: icons recolour
// themselves — grey at rest, blue when active — by their own colour.

import {
  useCallback, useEffect, useLayoutEffect, useRef, useState,
  type KeyboardEvent,
} from "react";
import {
  HouseIcon, OrdersIcon, ProductsIcon, DeliveryIcon, MoreIcon, type IconType,
} from "./icons";

export type LiquidNavItem = { label: string; icon: IconType };

export const DEFAULT_ITEMS: LiquidNavItem[] = [
  { label: "Home", icon: HouseIcon },
  { label: "Orders", icon: OrdersIcon },
  { label: "Products", icon: ProductsIcon },
  { label: "Delivery", icon: DeliveryIcon },
  { label: "More", icon: MoreIcon },
];

export type LiquidNavBarProps = {
  items?: LiquidNavItem[];
  defaultIndex?: number;
  activeIndex?: number;
  onChange?: (index: number) => void;
  /** Water colour (the icons take it too when active). */
  accent?: string;
  ariaLabel?: string;
  className?: string;
};

/* Travel spring: stiff and just under-damped, so the drop runs fast and
   lands with a little life in it. The neck is a lazier spring on the
   drop's SPEED, so the tail stretches out while running and melts back
   in as the drop slows — that lag is what makes it read as liquid. */
const K_TRAVEL = 300;
const C_TRAVEL = 27;
const K_NECK = 90;
const C_NECK = 15;
const V_REF = 1100; // px/s that counts as full stretch
const TAU = Math.PI * 2;

type Spot = { x: number; cy: number };

const clamp = (n: number, lo: number, hi: number) => (n < lo ? lo : n > hi ? hi : n);
const normAng = (a: number) => ((a % TAU) + TAU) % TAU;
const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* Outline of the union of two circles on the same line (drop + its tail):
   sample both circles, drop the points hidden inside the other circle,
   and walk the outer arc of each. For external tangents the radii are
   parallel, so sorting each kept arc by angle relative to the other
   centre walks both arcs in the same rotational direction and the two
   joins land on the correct sides. Returns null for a single circle and
   "separate" when the tail has pinched fully off. */
function unionPoints(
  x1: number, y1: number, r1: number,
  x2: number, y2: number, r2: number,
): { x: number; y: number }[] | "separate" | null {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const d = Math.hypot(dx, dy);
  if (r2 <= 0.4 || d < 0.5) return null;
  if (d > (r1 + r2) * 0.98) return "separate";
  const walk = (
    cx: number, cy: number, r: number,
    ox: number, oy: number, orad: number, n: number,
  ) => {
    const base = Math.atan2(oy - cy, ox - cx);
    const kept: { rel: number; x: number; y: number }[] = [];
    for (let i = 0; i < n; i++) {
      const th = (i / n) * TAU;
      const px = cx + r * Math.cos(th);
      const py = cy + r * Math.sin(th);
      if (Math.hypot(px - ox, py - oy) > orad - 0.4) {
        kept.push({ rel: normAng(th - base), x: px, y: py });
      }
    }
    kept.sort((a, b) => a.rel - b.rel);
    return kept.map((p) => ({ x: p.x, y: p.y }));
  };
  return [
    ...walk(x1, y1, r1, x2, y2, r2, 56),
    ...walk(x2, y2, r2, x1, y1, r1, 40),
  ];
}

/** Trace a closed, smoothed path through pts (quadratic midpoints). */
function traceSmooth(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[]) {
  const n = pts.length;
  if (n < 3) return;
  ctx.beginPath();
  ctx.moveTo((pts[n - 1].x + pts[0].x) / 2, (pts[n - 1].y + pts[0].y) / 2);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % n];
    ctx.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2);
  }
  ctx.closePath();
}

export default function LiquidNavBar({
  items = DEFAULT_ITEMS,
  defaultIndex = 0,
  activeIndex,
  onChange,
  accent = "#2E7CF6",
  ariaLabel = "Sections",
  className = "",
}: LiquidNavBarProps) {
  const start = clamp(defaultIndex, 0, items.length - 1);
  const [active, setActive] = useState(start);

  const barRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const iconRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const sim = useRef({
    W: 0, H: 0, dpr: 1, pitch: 0, R: 22, spots: [] as Spot[],
    active: start, x: 0, v: 0, dir: 1,
    neck: 0, neckV: 0, slosh: 0,
    wobT: 1, wobAmp: 0, phase: "rest" as "rest" | "travel",
    raf: 0, last: 0,
  });

  const draw = useCallback((now: number) => {
    const s = sim.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !s.W) return;
    const spot = s.spots[s.active];
    if (!spot) return;
    const t = now / 1000;
    const cy = spot.cy - 2 + Math.sin(t * 1.5) * 0.5; // nudged up, barely-there float
    const R = s.R;

    ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
    ctx.clearRect(0, 0, s.W, s.H);

    /* The water film along the bar's floor: a shallow band that tilts
       (sloshes) against the direction of travel and breathes gently. */
    const baseY = s.H - 7;
    const grad = ctx.createLinearGradient(0, baseY - 6, 0, s.H);
    grad.addColorStop(0, "rgba(46,124,246,0.07)");
    grad.addColorStop(1, "rgba(46,124,246,0.16)");
    ctx.beginPath();
    ctx.moveTo(0, s.H);
    for (let px = 0; px <= s.W; px += 8) {
      const y =
        baseY +
        Math.sin(px * 0.045 + t * 2.1) * 1.1 +
        s.slosh * ((px / s.W) - 0.5) * 2;
      ctx.lineTo(px, y);
    }
    ctx.lineTo(s.W, s.H);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    /* The drop: speed stretches it, arrival wobble squashes it (jelly),
       and both are applied as one scale about the drop's centre. */
    const e = clamp(Math.abs(s.v) / V_REF, 0, 1);
    let wob = 0;
    if (s.wobT < 0.7) {
      wob = s.wobAmp * Math.exp(-s.wobT * 6.5) * Math.sin(s.wobT * 34);
    }
    const sx = 1 + e * 0.22 + wob * 0.35;
    const sy = 1 - e * 0.12 - wob * 0.26;

    const maxNeck = s.pitch * 0.6;
    const neckLen = s.neck;
    const tx = s.x - s.dir * neckLen;
    const tr = neckLen < 2 ? 0 : R * clamp(0.6 - 0.34 * (neckLen / Math.max(1, maxNeck)), 0.16, 0.6);

    const fill = ctx.createLinearGradient(0, cy - R, 0, cy + R);
    fill.addColorStop(0, "#93C2FF");
    fill.addColorStop(0.45, "#55A0FA");
    fill.addColorStop(1, "#2E7CF6");

    ctx.save();
    ctx.translate(s.x, cy);
    ctx.scale(sx, sy);
    ctx.translate(-s.x, -cy);

    const union = unionPoints(s.x, cy, R, tx, cy, tr);
    ctx.fillStyle = fill;
    if (union === null) {
      ctx.beginPath();
      ctx.arc(s.x, cy, R, 0, TAU);
      ctx.fill();
    } else if (union === "separate") {
      ctx.beginPath();
      ctx.arc(s.x, cy, R, 0, TAU);
      ctx.arc(tx, cy, tr, 0, TAU);
      ctx.fill();
    } else {
      traceSmooth(ctx, union);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(20,80,180,0.22)";
    ctx.lineWidth = 1;
    if (union !== null && union !== "separate") {
      traceSmooth(ctx, union);
      ctx.stroke();
    }

    /* Gloss: a soft white sheen riding the drop's top-left, and a faint
       caustic near its floor — the two marks that sell "water". */
    ctx.beginPath();
    ctx.ellipse(s.x - R * 0.34, cy - R * 0.44, R * 0.30, R * 0.15, -0.5, 0, TAU);
    ctx.fillStyle = "rgba(255,255,255,0.50)";
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(s.x + R * 0.10, cy + R * 0.52, R * 0.42, R * 0.14, 0, 0, TAU);
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    ctx.fill();
    ctx.restore();
  }, []);

  const measure = useCallback(() => {
    const s = sim.current;
    const bar = barRef.current;
    const canvas = canvasRef.current;
    if (!bar || !canvas) return false;
    const b = bar.getBoundingClientRect();
    if (!b.width) return false;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const changed = b.width !== s.W || b.height !== s.H || dpr !== s.dpr;
    s.W = b.width;
    s.H = b.height;
    s.dpr = dpr;
    // Assigning canvas.width — even to the same value — CLEARS the canvas,
    // which wiped the resting drop whenever a ResizeObserver pass ran
    // after the draw. Only touch it when the pixel size really changes.
    const cw = Math.round(b.width * dpr);
    const ch = Math.round(b.height * dpr);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    s.spots = items.map((_, i) => {
      const r = itemRefs.current[i]?.getBoundingClientRect();
      const ir = iconRefs.current[i]?.getBoundingClientRect();
      return {
        x: r ? r.left + r.width / 2 - b.left : 0,
        cy: ir ? ir.top + ir.height / 2 - b.top : s.H / 2,
      };
    });
    s.pitch = itemRefs.current[0]?.getBoundingClientRect().width ?? 0;
    const iconH = iconRefs.current[0]?.getBoundingClientRect().height ?? 24;
    // The drop is a bead the icon stands in, NOT a badge behind it: kept
    // well inside the icon's own footprint so it never reaches the label
    // below or swallows the glyph.
    s.R = clamp(iconH * 0.68, 15, 17.5);
    return changed;
  }, [items]);

  const step = useCallback(
    (now: number) => {
      const s = sim.current;
      s.raf = 0;
      const target = s.spots[s.active];
      if (!target) return;
      const dt = Math.min(0.05, (now - s.last) / 1000 || 0.016);
      s.last = now;

      // travel spring, sub-stepped so a dropped frame cannot blow it up
      let rem = dt;
      while (rem > 0) {
        const d = Math.min(1 / 240, rem);
        s.v += (K_TRAVEL * (target.x - s.x) - C_TRAVEL * s.v) * d;
        s.x += s.v * d;
        rem -= d;
      }
      if (s.v > 30) s.dir = 1;
      else if (s.v < -30) s.dir = -1;

      // neck: a lazy spring chasing the speed — stretches out on the run,
      // melts back as the drop slows
      const maxNeck = s.pitch * 0.6;
      const neckTarget = clamp(Math.abs(s.v) / V_REF, 0, 1) * maxNeck;
      rem = dt;
      while (rem > 0) {
        const d = Math.min(1 / 240, rem);
        s.neckV += (K_NECK * (neckTarget - s.neck) - C_NECK * s.neckV) * d;
        s.neck += s.neckV * d;
        rem -= d;
      }
      if (s.neck < 0) {
        s.neck = 0;
        s.neckV = 0;
      }

      // slosh: the film tilts against the motion, then levels out
      const sloshTarget = clamp(-s.v * 0.006, -4, 4);
      s.slosh += (sloshTarget - s.slosh) * Math.min(1, dt * 7);

      // arrival: close and slow → settle, and spend the leftover speed
      // as a jelly wobble
      if (s.phase === "travel") {
        if (Math.abs(target.x - s.x) < 1.6 && Math.abs(s.v) < 110) {
          s.phase = "rest";
          s.wobAmp = clamp(Math.abs(s.v) / V_REF, 0.12, 0.34);
          s.wobT = 0;
        }
      } else if (s.wobT < 1) {
        s.wobT += dt;
      }

      draw(now);

      const asleep =
        s.phase === "rest" &&
        s.wobT >= 0.7 &&
        Math.abs(target.x - s.x) < 0.05 &&
        Math.abs(s.v) < 0.5 &&
        s.neck < 0.3;
      if (asleep) {
        s.x = target.x;
        s.v = 0;
        s.neck = 0;
        s.neckV = 0;
        s.slosh = 0;
        draw(now);
      } else {
        s.raf = requestAnimationFrame(step);
      }
    },
    [draw],
  );

  const wake = useCallback(() => {
    const s = sim.current;
    if (s.raf) return;
    s.last = performance.now();
    s.raf = requestAnimationFrame(step);
  }, [step]);

  const settle = useCallback(() => {
    const s = sim.current;
    const spot = s.spots[s.active];
    if (!spot) return;
    s.x = spot.x;
    s.v = 0;
    s.neck = 0;
    s.neckV = 0;
    s.slosh = 0;
    s.wobT = 1;
    s.phase = "rest";
    draw(performance.now());
  }, [draw]);

  const select = useCallback(
    (i: number) => {
      const s = sim.current;
      if (!s.spots.length) measure();
      if (i === s.active) {
        // Re-tap: a knock — the drop bobs in place.
        if (!reducedMotion()) {
          s.wobAmp = 0.22;
          s.wobT = 0;
          s.phase = "rest";
          wake();
        }
        return;
      }
      s.active = i;
      setActive(i);
      onChangeRef.current?.(i);
      if (reducedMotion()) {
        settle();
        return;
      }
      s.phase = "travel";
      wake();
    },
    [measure, settle, wake],
  );

  /* Controlled mode: parent moved activeIndex (e.g. Home's "See all"). */
  const lastControlled = useRef(activeIndex);
  useEffect(() => {
    if (activeIndex === undefined) return;
    if (lastControlled.current === activeIndex) return;
    lastControlled.current = activeIndex;
    if (activeIndex !== sim.current.active) select(activeIndex);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex]);

  useLayoutEffect(() => {
    measure();
    settle();
    const bar = barRef.current;
    if (!bar) return;
    const ro = new ResizeObserver(() => {
      if (measure() && sim.current.phase === "rest") settle();
    });
    ro.observe(bar);
    return () => ro.disconnect();
  }, [measure, settle]);

  useEffect(() => {
    const s = sim.current;
    return () => {
      if (s.raf) cancelAnimationFrame(s.raf);
      s.raf = 0;
    };
  }, []);

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const n = (i + dir + items.length) % items.length;
    itemRefs.current[n]?.focus();
    select(n);
  };

  return (
    <nav
      ref={barRef}
      aria-label={ariaLabel}
      className={`lnav-bar ${className}`}
      style={{ ["--lnav-acc" as string]: accent }}
    >
      {/* The water: clipped inside the pill, UNDER the icons. */}
      <div className="lnav-liquid" aria-hidden="true">
        <canvas ref={canvasRef} />
      </div>
      <ul className="lnav-items">
        {items.map(({ label, icon: Icon }, i) => (
          <li key={label}>
            <button
              ref={(el) => {
                itemRefs.current[i] = el;
              }}
              type="button"
              className="lnav-item"
              data-on={active === i ? "1" : "0"}
              aria-current={active === i ? "page" : undefined}
              onClick={() => select(i)}
              onKeyDown={(e) => onKeyDown(e, i)}
            >
              <span
                className="lnav-ic"
                ref={(el) => {
                  iconRefs.current[i] = el;
                }}
              >
                <Icon strokeWidth={2} focusable="false" />
              </span>
              <span className="lnav-label">{label}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

// --- Component ---
/**
 * Crest — Liquid Bottom Navigation Tab Bar, a free piece by Code and Chill.
 * Full component: 3 skins with a skin picker and real hash-linked sections: https://codeandchill.store/components/crest?utm_source=21st&utm_medium=code
 *
 * Copied from the source the user supplied (2026-12-05). Only adaptations:
 * lucide-react icons are replaced by local inline SVG icon components with
 * the same props shape, and DEFAULT_ITEMS are this app's five tabs.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import {
  HouseIcon, OrdersIcon, ProductsIcon, DeliveryIcon, MoreIcon, type IconType,
} from "./icons";

/* =========================================================================
   Crest: a tab bar whose marker is a body of liquid.

   The marker does not slide under the icon. It feeds it. A body of liquid
   lies along the bar's bottom edge; pick a tab and its crest runs down the
   bar, rears up under the icon you chose, pinches off a single bead, and
   the bead floods the icon from underneath.

     rest ──▸ travel ──▸ pinch ──▸ fly ──▸ flood ──▸ rest
               (spring)   (90ms)  (100ms)  (200ms)

   The liquid is ONE closed SVG path whose baseline is the bar's bottom
   edge, drawn in a layer clipped to the bar. One rAF loop owns three
   numbers and nothing else:

     x, v    where the crest is and how fast it moves   (a damped spring)
     h       how tall it is                             (a second spring)
     spike   how hard it is pinching off a bead         (a short ramp)

   Lean and width are not state. They are read off v every frame: a moving
   body of liquid cannot hold a peak, so speed flattens the mound, steepens
   its leading flank and stretches its trailing one.

   The icon is not told to fill by a class. The bead tells it, by arriving:
   a disc grows from the icon's bottom-centre, exactly where the bead lands,
   and is the single edge between the outline and the solid icon.
   ========================================================================= */

export type CrestItem = {
  label: string;
  /** Any icon component with the lucide props shape. */
  icon: IconType;
};

export const DEFAULT_ITEMS: CrestItem[] = [
  { label: "Home", icon: HouseIcon },
  { label: "Orders", icon: OrdersIcon },
  { label: "Products", icon: ProductsIcon },
  { label: "Delivery", icon: DeliveryIcon },
  { label: "More", icon: MoreIcon },
];

/* Lilac is the original's reference look; ink is its dark skin. */
const PALETTE = {
  light: { bar: "#ffffff", acc: "#6936ea", edge: 16, rim: 20, shade: "rgba(60, 20, 130, .14)" },
  dark: { bar: "#332a66", acc: "#b79bff", edge: 22, rim: 22, shade: "rgba(0, 0, 0, .55)" },
} as const;

export type CrestTabBarProps = {
  items?: CrestItem[];
  /** Tab that starts selected. */
  defaultIndex?: number;
  /** Controlled active index. Pair with onChange. */
  activeIndex?: number;
  /** Called with the new index when a different tab is picked. */
  onChange?: (index: number) => void;
  /** Liquid and icon colour. Defaults to the theme's accent. */
  accent?: string;
  theme?: "light" | "dark";
  /** Accessible name of the <nav>. */
  ariaLabel?: string;
  className?: string;
};

/* Liquid geometry, as ratios of ONE length: the item pitch. Pitch is how far
   the crest travels, so tying its height and width to the same number keeps
   the mound the same SHAPE at every viewport. */
const K = {
  hillH: 0.206, // crest height     / pitch
  hillW: 0.35, //  crest half-width / pitch
  bead: 0.052, //  bead radius      / pitch
  spike: 0.1, //   pinch pull       / pitch
  flat: 0.32, //   how much speed flattens the crest
  lead: 0.5, //    how much speed steepens the front
  trail: 0.85, //  how much speed stretches the tail
};
/* The spring that carries the crest, and the speed lean is measured against. */
const SPRING_K = 260;
const SPRING_C = 28;
const V_MAX = 900;
/* The height spring is stiffer than the travel spring: it is what makes the
   mound slump when the bead leaves, and lag as it flattens into a run. */
const H_K = 520;
const H_C = 32;
const T_PINCH = 0.09;
const T_FLY = 0.1;
const SEGMENTS = 44; // samples across the crest
const TIP = 0.3; //     how narrow the pinch is, as a fraction of half-width

type Phase = "rest" | "travel" | "pinch" | "fly";
type Spot = { x: number; entry: number };

const clamp = (n: number, lo: number, hi: number) => (n < lo ? lo : n > hi ? hi : n);
const outCubic = (u: number) => 1 - Math.pow(1 - u, 3);
const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* One closed path: up the leading flank, over the crest, down the trailing
   flank, then along the bar's bottom edge back to the start. The two flanks
   get DIFFERENT half-widths, which is the lean. The mound is a raised cosine
   (flat where it meets the baseline, so the toes never show a seam); the
   pinch is a narrow cone on top with a real corner at its apex, because a
   liquid pulling a bead off itself comes to a point. */
function crestPath(H: number, cx: number, h: number, hwL: number, hwR: number, spike: number) {
  let d = `M${(cx - hwL).toFixed(2)} ${H.toFixed(2)}`;
  for (let i = 0; i <= SEGMENTS; i++) {
    const s = -1 + (2 * i) / SEGMENTS;
    const x = cx + (s < 0 ? s * hwL : s * hwR);
    const mound = 0.5 * (1 + Math.cos(Math.PI * s));
    const tip = spike > 0 ? Math.pow(Math.max(0, 1 - Math.abs(s) / TIP), 2) : 0;
    d += `L${x.toFixed(2)} ${(H - h * mound - spike * tip).toFixed(2)}`;
  }
  return d + `L${(cx + hwR).toFixed(2)} ${H.toFixed(2)}Z`;
}

const CSS = `
@property --ct-k { syntax: "<number>"; inherits: true; initial-value: 0; }
.ct-bar {
  --ct-pitch: clamp(58px, 3.2vw + 42px, 88px);
  --ct-bar-h: calc(var(--ct-pitch) * 1.19);
  --ct-icon: clamp(20px, calc(var(--ct-pitch) * .318), 28px);
  --ct-pad: calc(var(--ct-pitch) * .42);
  --ct-out: cubic-bezier(.22, .84, .3, 1);
  --ct-in: cubic-bezier(.55, 0, .78, .2);
  position: relative;
  max-width: 100%;
  border-radius: 999px;
  background: var(--ct-bg);
  box-shadow:
    0 0 0 1px var(--ct-rim),
    0 1px 0 var(--ct-edge) inset,
    0 22px 48px -22px var(--ct-shade),
    0 4px 12px -7px var(--ct-shade);
}
.ct-liquid { position: absolute; inset: 0; border-radius: inherit; overflow: hidden; pointer-events: none; }
.ct-liquid svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; fill: var(--ct-acc); }
.ct-items { position: relative; display: flex; margin: 0; padding: 0 var(--ct-pad); list-style: none; }
.ct-items > li { display: flex; }
.ct-item {
  --ct-k: 0;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
  width: var(--ct-pitch); height: var(--ct-bar-h);
  padding: 0; border: 0; background: none; cursor: pointer;
  /* Adaptation for this app (the approved seller design): resting icons are
     grey; the accent lives in the liquid and in the flooded active icon. */
  color: #64748B;
  border-radius: 999px;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.ct-item[data-on="1"] { --ct-k: 1; color: var(--ct-acc); }
.ct-label { font-size: 9.5px; font-weight: 600; line-height: 1; letter-spacing: .01em; }
/* Out fast, in slow: liquid leaving is a departure, liquid arriving is an event. */
.ct-boot .ct-item { transition: --ct-k .12s var(--ct-in); }
.ct-boot .ct-item[data-on="1"] { transition: --ct-k .2s var(--ct-out); }
/* The ring goes around the ICON, not the tall cell, which would read as the bar being focused. */
.ct-item:focus-visible { outline: none; }
.ct-item:focus-visible .ct-ic::after {
  content: ""; position: absolute; inset: calc(var(--ct-icon) * -.45);
  border-radius: 999px; outline: 2px solid var(--ct-acc);
}
.ct-ic {
  position: relative; display: block;
  width: var(--ct-icon); height: var(--ct-icon);
  /* a flooded icon has just taken on a drop, so it sits a hair lower */
  transform: translate3d(0, calc(var(--ct-k) * .8px), 0);
}
.ct-glyph { position: absolute; inset: 0; transition: transform .22s var(--ct-out); }
@media (hover: hover) { .ct-item:hover .ct-glyph { transform: scale(1.08); } }
.ct-item:active .ct-glyph { transform: scale(.93); transition-duration: .08s; }
.ct-glyph svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; overflow: visible; }
/* The flood. ONE disc, centred on the icon's bottom-centre (where the bead
   lands), used twice: as a hole in the outline and as the clip of the solid
   icon. Both share the same radius, so the boundary is a single edge: the
   liquid level. 1.125 × size reaches the furthest corner, so --ct-k runs a
   clean 0 → 1. */
.ct-line {
  --ct-r: calc(var(--ct-k) * var(--ct-icon) * 1.125);
  -webkit-mask-image: radial-gradient(circle at 50% 100%, transparent var(--ct-r), #000 var(--ct-r));
  mask-image: radial-gradient(circle at 50% 100%, transparent var(--ct-r), #000 var(--ct-r));
}
.ct-solid { clip-path: circle(calc(var(--ct-k) * var(--ct-icon) * 1.125) at 50% 100%); }
.ct-sr {
  position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden;
  clip-path: inset(50%); white-space: nowrap; border: 0;
}
@media (prefers-reduced-motion: reduce) {
  .ct-boot .ct-item, .ct-boot .ct-item[data-on="1"] { transition: none; }
  .ct-glyph { transition: none; }
  .ct-item:hover .ct-glyph, .ct-item:active .ct-glyph { transform: none; }
}
`;

export default function CrestTabBar({
  items = DEFAULT_ITEMS,
  defaultIndex = 0,
  activeIndex,
  onChange,
  accent,
  theme = "light",
  ariaLabel = "Sections",
  className = "",
}: CrestTabBarProps) {
  const pal = PALETTE[theme];
  const acc = accent ?? pal.acc;
  const start = clamp(defaultIndex, 0, items.length - 1);

  const [active, setActive] = useState(start);
  const [flooded, setFlooded] = useState(start);
  const [booted, setBooted] = useState(false);

  const barRef = useRef<HTMLElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const bodyRef = useRef<SVGPathElement>(null);
  const beadRef = useRef<SVGCircleElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const iconRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  /* Everything the loop touches lives in one ref: the springs run outside React. */
  const sim = useRef({
    W: 0, H: 0, hillH: 0, hillW: 0, beadR: 0, spikeH: 0, spots: [] as Spot[],
    active: start, x: 0, v: 0, h: 0, hv: 0, spike: 0,
    phase: "rest" as Phase, t0: 0, entryY: 0, beadFrom: 0, bx: 0, by: 0, br: 0,
    raf: 0, last: 0,
  });

  const draw = useCallback(() => {
    const s = sim.current;
    const body = bodyRef.current;
    const bead = beadRef.current;
    if (!body || !bead || !s.W) return;
    const leanN = clamp(s.v / V_MAX, -1, 1);
    const mag = Math.abs(leanN);
    const front = s.hillW * (1 - K.lead * mag); // leading flank steepens
    const back = s.hillW * (1 + K.trail * mag); // trailing flank stretches
    const hwL = leanN >= 0 ? back : front;
    const hwR = leanN >= 0 ? front : back;
    body.setAttribute("d", crestPath(s.H, s.x, s.h, hwL, hwR, s.spike));
    bead.setAttribute("cx", s.bx.toFixed(2));
    bead.setAttribute("cy", s.by.toFixed(2));
    bead.setAttribute("r", s.br.toFixed(2));
  }, []);

  /* Measure the bar; returns false when nothing changed. */
  const measure = useCallback(() => {
    const s = sim.current;
    const bar = barRef.current;
    const svg = svgRef.current;
    if (!bar || !svg) return false;
    const b = bar.getBoundingClientRect();
    if (!b.width) return false;
    if (b.width === s.W && b.height === s.H && s.spots.length === items.length) return false;
    s.W = b.width;
    s.H = b.height;
    svg.setAttribute("viewBox", `0 0 ${s.W.toFixed(2)} ${s.H.toFixed(2)}`);
    s.spots = items.map((_, i) => {
      const r = itemRefs.current[i]?.getBoundingClientRect();
      const ir = iconRefs.current[i]?.getBoundingClientRect();
      return { x: r ? r.left + r.width / 2 - b.left : 0, entry: ir ? ir.bottom - b.top : s.H / 2 };
    });
    const pitch = itemRefs.current[0]?.getBoundingClientRect().width ?? 0;
    s.hillH = pitch * K.hillH;
    s.hillW = pitch * K.hillW;
    s.beadR = pitch * K.bead;
    s.spikeH = pitch * K.spike;
    // the crest has to fit under the icon it is feeding, whatever the bar
    const room = s.spots[0]?.entry ?? 0;
    if (s.hillH > (s.H - room) * 0.62) s.hillH = (s.H - room) * 0.62;
    return true;
  }, [items]);

  const step = useCallback(
    (now: number) => {
      const s = sim.current;
      s.raf = 0;
      const target = s.spots[s.active];
      if (!target) return;
      const dt = Math.min(0.05, (now - s.last) / 1000 || 0.016);
      s.last = now;

      // travel: a damped spring, integrated in sub-steps so a dropped frame cannot blow it up
      let rem = dt;
      while (rem > 0) {
        const d = Math.min(1 / 240, rem);
        s.v += (SPRING_K * (target.x - s.x) - SPRING_C * s.v) * d;
        s.x += s.v * d;
        rem -= d;
      }

      // height: speed flattens it, and the spring lags behind that, as a body of liquid does
      const hTarget = s.hillH * (1 - K.flat * clamp(Math.abs(s.v) / V_MAX, 0, 1));
      rem = dt;
      while (rem > 0) {
        const d = Math.min(1 / 240, rem);
        s.hv += (H_K * (hTarget - s.h) - H_C * s.hv) * d;
        s.h += s.hv * d;
        rem -= d;
      }

      const t = now / 1000;
      if (s.phase === "travel") {
        // The crest rears up as it ARRIVES; waiting for the spring's last 1% puts a dead beat in.
        const settled = Math.abs(target.x - s.x) < s.hillW * 0.14 && Math.abs(s.v) < V_MAX * 0.16;
        if (settled || t - s.t0 > 0.7) {
          s.phase = "pinch";
          s.t0 = t;
        }
      }

      if (s.phase === "pinch") {
        const u = clamp((t - s.t0) / T_PINCH, 0, 1);
        s.spike = s.spikeH * outCubic(u);
        s.br = s.beadR * u;
        s.bx = s.x;
        s.by = s.H - s.h - s.spike - s.br * 0.35;
        if (u >= 1) {
          s.phase = "fly";
          s.t0 = t;
          s.beadFrom = s.by;
          s.hv -= s.hillH * 6; // the crest slumps as the bead leaves
        }
      } else if (s.phase === "fly") {
        const u = clamp((t - s.t0) / T_FLY, 0, 1);
        s.spike = s.spikeH * (1 - outCubic(u));
        s.bx = s.x;
        s.by = s.beadFrom + (s.entryY - s.beadFrom) * outCubic(u);
        s.br = s.beadR * (1 - clamp((u - 0.66) / 0.34, 0, 1));
        if (u >= 1) {
          s.phase = "rest";
          s.spike = 0;
          s.br = 0;
          setFlooded(s.active); // the bead has arrived: the icon floods
        }
      } else if (s.phase !== "travel") {
        s.spike = 0;
        s.br = 0;
      }

      draw();

      const asleep =
        s.phase === "rest" &&
        Math.abs(target.x - s.x) < 0.05 && Math.abs(s.v) < 0.5 &&
        Math.abs(hTarget - s.h) < 0.05 && Math.abs(s.hv) < 0.5;
      if (asleep) {
        s.x = target.x; s.v = 0; s.h = hTarget; s.hv = 0;
        draw();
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

  /* Snap the liquid to the active tab: first paint, resize, reduced motion. */
  const settle = useCallback(() => {
    const s = sim.current;
    const spot = s.spots[s.active];
    if (!spot) return;
    s.x = spot.x; s.v = 0; s.h = s.hillH; s.hv = 0;
    s.spike = 0; s.br = 0; s.phase = "rest";
    s.entryY = spot.entry;
    draw();
  }, [draw]);

  const select = useCallback(
    (i: number) => {
      const s = sim.current;
      if (!s.spots.length) return;
      if (i === s.active) {
        // Re-picking the tab you are on: the crest takes the tap as a knock and bobs.
        if (s.phase === "rest" && !reducedMotion()) {
          s.hv += s.hillH * 5;
          wake();
        }
        return;
      }
      s.active = i;
      s.entryY = s.spots[i].entry;
      setActive(i);
      onChangeRef.current?.(i);

      if (reducedMotion()) {
        settle();
        setFlooded(i);
        return;
      }
      // The old icon drains the instant the choice is made; the liquid is leaving it.
      setFlooded(-1);
      s.phase = "travel";
      s.t0 = performance.now() / 1000;
      s.spike = 0;
      s.br = 0;
      wake();
    },
    [settle, wake],
  );

  /* Controlled mode: when the parent moves activeIndex (e.g. "See all"
     jumping to the Orders tab), run the same liquid travel to it. */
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
      if (measure()) settle();
    });
    ro.observe(bar);
    // Transitions stay off until after the first paint, or the active icon floods itself on load.
    let r2 = 0;
    const r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => setBooted(true));
    });
    return () => {
      ro.disconnect();
      cancelAnimationFrame(r1);
      cancelAnimationFrame(r2);
    };
  }, [measure, settle]);

  useEffect(() => {
    const s = sim.current;
    return () => {
      if (s.raf) cancelAnimationFrame(s.raf);
      s.raf = 0;
    };
  }, []);

  // A tab bar is a one-dimensional control: the arrow keys walk it.
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const n = (i + dir + items.length) % items.length;
    itemRefs.current[n]?.focus();
    select(n);
  };

  const vars = {
    "--ct-bg": pal.bar,
    "--ct-acc": acc,
    "--ct-edge": `color-mix(in srgb, ${acc} ${pal.edge}%, transparent)`,
    "--ct-rim": `color-mix(in srgb, ${acc} ${pal.rim}%, transparent)`,
    "--ct-shade": pal.shade,
  } as CSSProperties;

  return (
    <nav ref={barRef} aria-label={ariaLabel} className={`ct-bar ${booted ? "ct-boot" : ""} ${className}`} style={vars}>
      <style>{CSS}</style>
      {/* The liquid: clipped to the bar, drawn beneath the icons. */}
      <div className="ct-liquid" aria-hidden="true">
        <svg ref={svgRef} viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">
          <path ref={bodyRef} d="" />
          <circle ref={beadRef} cx="0" cy="0" r="0" />
        </svg>
      </div>

      <ul className="ct-items">
        {items.map(({ label, icon: Icon }, i) => (
          <li key={label}>
            <button
              ref={(el) => {
                itemRefs.current[i] = el;
              }}
              type="button"
              className="ct-item"
              data-on={flooded === i ? "1" : "0"}
              aria-current={active === i ? "page" : undefined}
              onClick={() => select(i)}
              onKeyDown={(e) => onKeyDown(e, i)}
            >
              <span
                className="ct-ic"
                ref={(el) => {
                  iconRefs.current[i] = el;
                }}
              >
                <span className="ct-glyph" aria-hidden="true">
                  {/* outline, with the flood disc cut out of it */}
                  <Icon className="ct-line" strokeWidth={2} focusable="false" />
                  {/* the same icon, solid, clipped to the flood disc */}
                  <Icon className="ct-solid" strokeWidth={2} fill="currentColor" focusable="false" />
                </span>
              </span>
              <span className="ct-label">{label}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

// NimbusNavBar — the owner's OWN Nimbus UI "Waterline" LiquidNavbar,
// ported faithfully to React from the vanilla port that runs in his BIOM
// app (tsg-biom-team/v122-preview-as-base/app/index.html, createNimbus).
//
// What it is: a CLEAR glass pill (SVG-refraction backdrop on desktop
// Chromium, blur glass everywhere else). Inside it, a WebGL water DROP —
// shader-drawn, two-body spring physics — sits settled around the ACTIVE
// item. On a tab change the drop stretches, splits off satellite droplets
// and merges at the new item, then ripples. There is NO travelling ball
// and NO blue slab: the water lives only around the active tab. When
// WebGL is unavailable the .nimbus-drop CSS element carries the
// indicator (data-gl="off"), exactly like the BIOM port.

import {
  useEffect, useRef,
  type KeyboardEvent, type MouseEvent,
} from "react";
import {
  HouseIcon, OrdersIcon, ProductsIcon, DeliveryIcon, MoreIcon, type IconType,
} from "./icons";

export type NimbusNavItem = { label: string; icon?: IconType };

export const DEFAULT_ITEMS: NimbusNavItem[] = [
  { label: "Home", icon: HouseIcon },
  { label: "Orders", icon: OrdersIcon },
  { label: "Products", icon: ProductsIcon },
  { label: "Delivery", icon: DeliveryIcon },
  { label: "More", icon: MoreIcon },
];

export type NimbusNavBarProps = {
  items?: NimbusNavItem[];
  activeIndex?: number;
  onChange?: (index: number) => void;
  ariaLabel?: string;
  className?: string;
  /** "nav" = the bottom dock bar (icon + label, 58px items);
      "tabs" = a full-width segmented tab row (labels only, 40px items)
      — the SAME water engine, sized for a top filter bar. */
  variant?: "nav" | "tabs";
};

/* ------------------------------------------------------------------ */
/* The component's own WebGL water shader — verbatim from the source.  */
/* ------------------------------------------------------------------ */

const PAD = 14;
const VERT = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";
const FRAG = [
  "precision highp float;",
  "uniform vec2 uRes;uniform float uDpr;uniform float uTime;uniform vec4 uPill;",
  "uniform vec4 uBlob[6];uniform float uSy[6];uniform vec4 uRip[6];uniform vec3 uMouse;uniform float uDark;uniform float uAmb;",
  "float sdRB(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}",
  "float sdCap(vec2 p,vec4 B,float sy){p-=B.xy;p.y/=sy;p.x=max(abs(p.x)-B.z,0.);return(length(p)-B.w)*min(1.,sy);}",
  "float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}",
  "float dropD(vec2 p){float d=1e4;for(int i=0;i<6;i++){if(uBlob[i].w>.5){d=smin(d,sdCap(p,uBlob[i],uSy[i]),13.);}}return d;}",
  "float pillD(vec2 p){vec2 h=uPill.zw*.5;return sdRB(p-uPill.xy-h,h,h.y);}",
  "float lens(float d,float w){float t=clamp(-d/w,0.,1.);return sqrt(1.-(1.-t)*(1.-t));}",
  "float waves(vec2 p){float w=0.;",
  " for(int i=0;i<6;i++){vec4 R=uRip[i];if(R.w>0.){float x=length(p-R.xy)-R.z*240.;w+=R.w*exp(-R.z*1.7)*sin(x*.3)*exp(-x*x/700.);}}",
  " vec2 m=p-uMouse.xy;w+=uMouse.z*3.6*exp(-dot(m,m)/1000.);",
  " w+=uAmb*(sin(p.x*.05+uTime*1.35)*.85+sin(p.x*.13-uTime*.95+p.y*.2)*.55+sin(p.y*.09-uTime*.6)*.4);return w;}",
  "float H(vec2 p){float dp=pillD(p);return lens(dp,uPill.w*.36)*2.4+lens(dropD(p),11.)*7.5+waves(p)*smoothstep(0.,7.,-dp);}",
  "float caus(vec2 p,float t){vec2 q=p;float c=0.;for(int i=0;i<3;i++){q+=vec2(sin(q.y*1.1+t),cos(q.x*1.3-t*.7))*.6;c+=1./(1.+16.*abs(sin(q.x)*sin(q.y)));}return c/3.;}",
  "void main(){",
  " vec2 p=vec2(gl_FragCoord.x,uRes.y*uDpr-gl_FragCoord.y)/uDpr;",
  " float dp=pillD(p);float dd=dropD(p);",
  " float h0=H(p);vec3 n=normalize(vec3(h0-H(p+vec2(1.,0.)),h0-H(p+vec2(0.,1.)),1.));",
  " vec3 V=vec3(0.,0.,1.);",
  " float spec=pow(max(dot(reflect(-normalize(vec3(-.45,-.8,.85)),n),V),0.),70.);",
  " float spec2=pow(max(dot(reflect(-normalize(vec3(.6,.75,.7)),n),V),0.),22.)*.3;",
  " float fres=clamp((1.-n.z)*4.,0.,1.);",
  " vec3 irid=mix(vec3(.80,.91,1.),vec3(.34,.56,.93),clamp(fres*.85+.3*sin(p.x*.012+uTime*.5),0.,1.));",
  " float pm=smoothstep(1.,-1.,dp);float dm=smoothstep(1.,-1.,dd)*smoothstep(1.,-2.,dp);",
  " float sh=smoothstep(9.,-9.,dropD(p-vec2(0.,5.)))*(1.-dm)*pm*(.11+.07*uDark);",
  " vec3 c=vec3(0.,.14,.36)*sh;float a=sh;",
  " float pa=clamp(pm*(fres*.5+spec*.9+spec2),0.,1.);",
  " c=mix(vec3(1.),irid,.5*fres)*pa+c*(1.-pa);a=pa+a*(1.-pa);",
  " float th=lens(dd,11.);",
  " float cs=caus((p+n.xy*th*18.)*.085,uTime*.9);",
  " vec3 tint=mix(vec3(.80,.95,1.),vec3(.55,.82,1.),uDark);",
  " float rim=dm*(1.-smoothstep(0.,8.,-dd));",
  " float cres=dm*smoothstep(.12,.55,dot(n.xy,normalize(vec2(.55,.85))))*smoothstep(0.,3.,-dd);",
  " float body=.5+.5*clamp(-n.y*3.,-1.,1.);",
  " float da=dm*(.26+.14*body)*(1.-.35*uDark);vec3 dc=mix(tint,vec3(1.),body*.6);",
  " float la=rim*.22;vec3 lc=mix(vec3(0.,.42,.78),vec3(.1,.55,.95),uDark);dc=lc*la+dc*da*(1.-la);da=la+da*(1.-la);",
  " la=clamp(cres*.7+smoothstep(.32,.85,cs)*.5*th*dm,0.,1.);dc=vec3(1.)*la+dc*(1.-la);da=la+da*(1.-la);",
  " la=clamp(dm*(spec*1.2+spec2*.5),0.,1.);dc=vec3(1.)*la+dc*(1.-la);da=la+da*(1.-la);",
  " la=dm*smoothstep(-2.,0.,dd)*.4;dc=mix(vec3(1.),irid,.35)*la+dc*(1.-la);da=la+da*(1.-la);",
  " c=dc+c*(1.-da);a=da+a*(1.-da);",
  " gl_FragColor=vec4(c,a);",
  "}",
].join("\n");

type GLCtx = {
  gl: WebGLRenderingContext;
  u: Record<string, WebGLUniformLocation | null>;
};

function initGL(canvas: HTMLCanvasElement): GLCtx | null {
  let gl: WebGLRenderingContext | null = null;
  try {
    gl = canvas.getContext("webgl", {
      premultipliedAlpha: true, alpha: true, antialias: false,
    }) as WebGLRenderingContext | null;
  } catch {
    /* no WebGL — CSS drop fallback carries the indicator */
  }
  if (!gl) return null;
  const g = gl;
  function sh(type: number, src: string) {
    const s = g.createShader(type);
    if (!s) return null;
    g.shaderSource(s, src);
    g.compileShader(s);
    return g.getShaderParameter(s, g.COMPILE_STATUS) ? s : null;
  }
  const vs = sh(g.VERTEX_SHADER, VERT);
  const fs = sh(g.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return null;
  const p = g.createProgram();
  if (!p) return null;
  g.attachShader(p, vs);
  g.attachShader(p, fs);
  g.linkProgram(p);
  if (!g.getProgramParameter(p, g.LINK_STATUS)) return null;
  g.useProgram(p);
  const buf = g.createBuffer();
  g.bindBuffer(g.ARRAY_BUFFER, buf);
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  const loc = g.getAttribLocation(p, "a");
  g.enableVertexAttribArray(loc);
  g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0);
  const u: Record<string, WebGLUniformLocation | null> = {};
  ["uRes", "uDpr", "uTime", "uPill", "uBlob", "uSy", "uRip", "uMouse", "uDark", "uAmb"]
    .forEach((n) => { u[n] = g.getUniformLocation(p, n); });
  return { gl: g, u };
}

function supportsRefraction(): boolean {
  if (typeof CSS === "undefined" || !CSS.supports) return false;
  const ua = navigator.userAgent;
  /* SVG-filter backdrop-filter is only actually painted by desktop
     Chromium. Chrome on Android reports support via CSS.supports but
     does not render the filter — so refraction is gated to fine-pointer
     devices and phones take the blur-glass path, like the BIOM port. */
  const finePointer = !!(
    window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches
  );
  return (
    finePointer &&
    /Chrome\/|Chromium\/|Edg\//.test(ua) &&
    !/Firefox\//.test(ua) &&
    !!CSS.supports("backdrop-filter", "url(#a)")
  );
}

/* The component's shared refraction filter (#nimbus-refract), injected
   once per page — identical to the BIOM port. */
let refractInjected = false;
function ensureRefractFilter() {
  if (refractInjected || document.getElementById("nimbus-refract")) {
    refractInjected = true;
    return;
  }
  refractInjected = true;
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("width", "0");
  svg.setAttribute("height", "0");
  svg.style.position = "absolute";
  svg.setAttribute("aria-hidden", "true");
  const filter = document.createElementNS(svgNS, "filter");
  filter.setAttribute("id", "nimbus-refract");
  filter.setAttribute("x", "0");
  filter.setAttribute("y", "0");
  filter.setAttribute("width", "100%");
  filter.setAttribute("height", "100%");
  filter.setAttribute("colorInterpolationFilters", "sRGB");
  filter.innerHTML =
    '<feTurbulence type="fractalNoise" baseFrequency="0.006 0.02" numOctaves="2" seed="7" result="noise"/>' +
    '<feGaussianBlur in="noise" stdDeviation="2" result="soft"/>' +
    '<feDisplacementMap in="SourceGraphic" in2="soft" scale="60" xChannelSelector="R" yChannelSelector="G"/>';
  svg.appendChild(filter);
  document.body.appendChild(svg);
}

/* Per-icon tap fx of the bottom nav in the source component. */
const FX_LIST = ["glow", "pop", "drop", "wave"];

type Body = { x: number; v: number };
type Sat = { x: number; y: number; vx: number; vy: number; r: number; k: number };
type Rip = { x: number; y: number; age: number; amp: number };

type Sim = {
  a: Body; b: Body; sy: { s: number; v: number }; lead: number; lagFrom: number;
  sats: Sat[]; rips: Rip[]; t: { x: number; cy: number; q: number; r: number };
  q: number;
  mouse: { x: number; y: number; s: number; on: boolean };
  moving: boolean; split: boolean; ready: boolean;
  w: number; h: number; visible: boolean; reduce: boolean;
  raf: number; last: number; time: number; glc: GLCtx | null; current: number;
};

const clampIdx = (i: number, n: number) => (i < 0 ? 0 : i > n - 1 ? n - 1 : i);

export default function NimbusNavBar({
  items = DEFAULT_ITEMS,
  activeIndex,
  onChange,
  ariaLabel = "Sections",
  className = "",
  variant = "nav",
}: NimbusNavBarProps) {
  const current = clampIdx(activeIndex ?? 0, items.length);

  const navRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dropRef = useRef<HTMLSpanElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const iconRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const itemsRef = useRef(items);
  itemsRef.current = items;

  /* Imperative surface the React handlers talk to (fx + ripples); the
     animation core itself lives in the mount effect, like the source's
     createNimbus closure. */
  const fxRef = useRef<{
    playFx: (i: number) => void;
    rippleAtIcon: (i: number, amp: number) => void;
    setCurrent: (i: number) => void;
  } | null>(null);

  useEffect(() => {
    const nav = navRef.current as HTMLElement;
    const canvas = canvasRef.current as HTMLCanvasElement;
    const dropEl = dropRef.current as HTMLSpanElement;
    if (!nav || !canvas || !dropEl) return;

    ensureRefractFilter();
    nav.setAttribute("data-refract", supportsRefraction() ? "on" : "off");

    const itemEls = () =>
      itemsRef.current.map((_, i) => itemRefs.current[i]).filter(
        (el): el is HTMLButtonElement => !!el,
      );

    const s: Sim = {
      a: { x: 0, v: 0 }, b: { x: 0, v: 0 }, sy: { s: 1, v: 0 }, lead: 0, lagFrom: 0,
      sats: [], rips: [], t: { x: 0, cy: 0, q: 0, r: 21 }, q: 0,
      mouse: { x: 0, y: 0, s: 0, on: false }, moving: false, split: false, ready: false,
      w: 0, h: 0, visible: true,
      reduce: !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches),
      raf: 0, last: 0, time: 0, glc: null, current: current,
    };

    /* LAZY GL + SELF-HEAL (from the source port): the context is created
       only when the nav is genuinely on screen, and a lost context is
       rebuilt on restore or retried, throttled. Until GL exists the CSS
       drop (.nimbus-drop, data-gl="off") carries the indicator. */
    let glRetryAt = 0;
    let ioReady = !("IntersectionObserver" in window);
    function ensureGL(): boolean {
      if (s.glc) return true;
      if (!ioReady || !s.visible) return false;
      const now = performance.now();
      if (now < glRetryAt) return false;
      glRetryAt = now + 1500;
      s.glc = canvas ? initGL(canvas) : null;
      nav.setAttribute("data-gl", s.glc ? "on" : "off");
      return !!s.glc;
    }
    const onCtxLost = (e: Event) => {
      e.preventDefault();
      s.glc = null;
      nav.setAttribute("data-gl", "off");
      glRetryAt = 0;
      draw();
    };
    const onCtxRestored = () => {
      glRetryAt = 0;
      if (ensureGL()) { s.ready = false; measure(); }
    };
    canvas.addEventListener("webglcontextlost", onCtxLost);
    canvas.addEventListener("webglcontextrestored", onCtxRestored);

    function draw() {
      const T = s.t;
      const sep = Math.abs(s.a.x - s.b.x);
      const thin = Math.min(sep / ((2 * (s.q + T.r)) || 1), 1);
      const r = T.r * (1 - 0.3 * thin);
      if (s.glc && s.glc.gl.isContextLost()) {
        s.glc = null;
        nav.setAttribute("data-gl", "off");
        glRetryAt = 0;
      }
      if (s.glc) {
        const g = s.glc.gl;
        const u = s.glc.u;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        g.viewport(0, 0, g.drawingBufferWidth, g.drawingBufferHeight);
        g.uniform2f(u.uRes, s.w + PAD * 2, s.h + PAD * 2);
        g.uniform1f(u.uDpr, dpr);
        g.uniform1f(u.uTime, s.time);
        g.uniform4f(u.uPill, PAD, PAD, s.w, s.h);
        const blobs = new Float32Array(24);
        const sy = new Float32Array(6).fill(1);
        const head = s.lead === 0 ? s.a : s.b;
        const tail = s.lead === 0 ? s.b : s.a;
        blobs.set(
          [head.x, T.cy, s.q * (1 - 0.25 * thin), T.r * (1 - 0.12 * thin),
           tail.x, T.cy, s.q * (1 - 0.8 * thin), T.r * (1 - 0.5 * thin)],
          0,
        );
        sy[0] = sy[1] = s.sy.s;
        s.sats.slice(0, 4).forEach((d, i) => { blobs.set([d.x, d.y, 0, d.r], 8 + i * 4); });
        g.uniform4fv(u.uBlob, blobs);
        g.uniform1fv(u.uSy, sy);
        const rips = new Float32Array(24);
        s.rips.slice(-6).forEach((pp, i) => { rips.set([pp.x, pp.y, pp.age, pp.amp], i * 4); });
        g.uniform4fv(u.uRip, rips);
        g.uniform3f(u.uMouse, s.mouse.x, s.mouse.y, s.mouse.s);
        g.uniform1f(u.uDark, 0);
        g.uniform1f(u.uAmb, s.reduce ? 0 : 1);
        g.clearColor(0, 0, 0, 0);
        g.clear(g.COLOR_BUFFER_BIT);
        g.drawArrays(g.TRIANGLES, 0, 3);
      } else if (dropEl) {
        const left = Math.min(s.a.x, s.b.x) - s.q - r - PAD;
        const width = sep + 2 * (s.q + r);
        dropEl.style.width = width + "px";
        dropEl.style.transform = "translateX(" + left + "px) scaleY(" + s.sy.s + ")";
      }
    }

    function step(dt: number, now: number) {
      const T = s.t;
      s.time += dt;
      s.q += (T.q - s.q) * Math.min(1, dt * 12);
      const bodies = [s.a, s.b];
      let still = true;
      if (s.reduce) {
        s.a.x = s.b.x = T.x;
        s.a.v = s.b.v = 0;
        s.sy.s = 1;
        s.sats = [];
      } else {
        bodies.forEach((B, i) => {
          const lead = i === s.lead;
          const k = lead ? 210 : 72;
          const c = lead ? 25 : 13;
          const f = !lead && now < s.lagFrom ? 0.08 : 1;
          B.v += (k * (T.x - B.x) - c * B.v) * dt * f;
          B.x += B.v * dt;
          const lo = PAD + 6 + s.q + T.r - 3;
          const hi = PAD + s.w - 6 - s.q - T.r + 3;
          if (B.x < lo || B.x > hi) {
            s.sy.v -= Math.min(Math.abs(B.v), 900) * 0.0016;
            B.x = Math.max(lo, Math.min(hi, B.x));
            B.v *= -0.25;
          }
          if (Math.abs(T.x - B.x) > 0.3 || Math.abs(B.v) > 3) still = false;
        });
        const L = bodies[s.lead];
        let syT = 1 - 0.2 * Math.min(Math.abs(L.v) / 1500, 1);
        /* idle breathing: at rest the drop gently pulses (±3.5% squash
           on a ~2.9s cycle) so the liquid visibly lives instead of
           freezing between tab switches */
        if (!s.moving) syT += Math.sin(s.time * 2.2) * 0.035;
        s.sy.v += (280 * (syT - s.sy.s) - 9 * s.sy.v) * dt;
        s.sy.s += s.sy.v * dt;
        if (Math.abs(s.sy.s - 1) > 0.002 || Math.abs(s.sy.v) > 0.02) still = false;
        const sep = Math.abs(s.a.x - s.b.x);
        const r = T.r * (1 - 0.3 * Math.min(sep / ((2 * (T.q + T.r)) || 1), 1));
        if (!s.split && s.moving && sep - 2 * T.q - 2 * r > -6) {
          s.split = true;
          const loB = bodies[1 - s.lead];
          const hiB = bodies[s.lead];
          [0.3, 0.5, 0.72].forEach((tt, j) => {
            s.sats.push({
              x: loB.x + (hiB.x - loB.x) * tt + (Math.random() - 0.5) * 6,
              y: T.cy + (Math.random() - 0.5) * 10,
              vx: (loB.v + hiB.v) * 0.45,
              vy: (Math.random() - 0.5) * 60,
              r: 5 + Math.random() * 3 - j * 0.5,
              k: 70 + Math.random() * 90,
            });
          });
        }
        s.sats = s.sats.filter((d) => {
          d.vx += (d.k * (T.x - d.x) - 9 * d.vx) * dt;
          d.vy += (90 * (T.cy - d.y) - 7 * d.vy) * dt;
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          d.x = Math.max(PAD + 8 + d.r, Math.min(PAD + s.w - 8 - d.r, d.x));
          d.y = Math.max(T.cy - T.r + d.r, Math.min(T.cy + T.r - d.r, d.y));
          if (Math.abs(T.x - d.x) < T.q + T.r * 0.5) d.r -= dt * 26;
          return d.r > 0.6;
        });
        if (s.sats.length) still = false;
      }
      if (s.moving && still) {
        s.moving = false;
        if (s.split || !s.reduce) {
          s.rips.push({ x: T.x, y: T.cy, age: 0, amp: s.split ? 1.2 : 0.7 });
        }
      }
      s.rips.forEach((pp) => { pp.age += dt; });
      s.rips = s.rips.filter((pp) => pp.age < 2.4);
      const target = s.mouse.on ? 1 : 0;
      s.mouse.s += (target - s.mouse.s) * Math.min(1, dt * 7);
    }

    function loop() {
      if (s.raf) return;
      s.last = performance.now();
      const tick = (now: number) => {
        const dt = Math.min((now - s.last) / 1000, 1 / 30);
        s.last = now;
        step(dt, now);
        draw();
        const busy = s.moving || s.rips.length > 0 || s.sats.length > 0 || s.mouse.s > 0.01;
        const onScreen = s.visible && !document.hidden;
        if (onScreen && (!s.reduce || busy)) s.raf = requestAnimationFrame(tick);
        else s.raf = 0;
      };
      s.raf = requestAnimationFrame(tick);
    }

    function measure() {
      const els = itemEls();
      const el = els[s.current] || els[0];
      if (!el || !nav.offsetWidth) return;
      ensureGL();
      s.w = nav.offsetWidth;
      s.h = nav.offsetHeight;
      const T = s.t;
      T.r = el.offsetHeight / 2;
      T.q = Math.max(0, el.offsetWidth / 2 - T.r);
      T.cy = PAD + el.offsetTop + el.offsetHeight / 2;
      const nx = PAD + el.offsetLeft + el.offsetWidth / 2;
      if (!s.ready) {
        s.a.x = s.b.x = nx;
        s.q = T.q;
        s.ready = true;
      } else if (Math.abs(nx - T.x) > 0.5) {
        s.lead = Math.abs(nx - s.a.x) <= Math.abs(nx - s.b.x) ? 0 : 1;
        s.lagFrom = performance.now() + 70;
        s.moving = true;
        s.split = false;
      }
      T.x = nx;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = s.w + PAD * 2;
      const H = s.h + PAD * 2;
      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        canvas.style.width = W + "px";
        canvas.style.height = H + "px";
      }
      loop();
    }

    function setCurrent(i: number) {
      if (i === s.current && s.ready) { measure(); return; }
      s.current = i;
      measure();
    }

    function ripple(x: number, y: number, amp: number) {
      if (s.reduce) return;
      s.rips.push({ x, y, age: 0, amp });
      loop();
    }
    function local(clientX: number, clientY: number) {
      const rect = nav.getBoundingClientRect();
      let scale = nav.offsetWidth ? rect.width / nav.offsetWidth : 1;
      if (!scale) scale = 1;
      return { x: (clientX - rect.left) / scale + PAD, y: (clientY - rect.top) / scale + PAD };
    }
    function iconCenter(i: number) {
      const el = iconRefs.current[i];
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return local(b.left + b.width / 2, b.top + b.height / 2);
    }
    function playFx(i: number) {
      const ico = iconRefs.current[i];
      if (!ico || s.reduce) return;
      const kind = FX_LIST[i] || "pop";
      ico.removeAttribute("data-fx");
      void ico.offsetWidth;
      ico.setAttribute("data-fx", kind);
      window.setTimeout(() => { ico.removeAttribute("data-fx"); }, 1300);
      const c = iconCenter(i);
      if (c && kind === "drop") window.setTimeout(() => { ripple(c.x, s.t.cy, 1.4); }, 430);
      if (c && kind === "glow") ripple(c.x, c.y, 0.5);
    }

    fxRef.current = {
      playFx,
      rippleAtIcon: (i, amp) => {
        const c = iconCenter(i);
        if (c) ripple(c.x, c.y, amp);
      },
      setCurrent,
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const p = local(e.clientX, e.clientY);
      s.mouse.x = p.x;
      s.mouse.y = p.y;
      s.mouse.on = true;
      loop();
    };
    const onPointerLeave = () => { s.mouse.on = false; loop(); };
    const onPointerDown = (e: PointerEvent) => {
      const p = local(e.clientX, e.clientY);
      ripple(p.x, p.y, 0.8);
    };
    nav.addEventListener("pointermove", onPointerMove);
    nav.addEventListener("pointerleave", onPointerLeave);
    nav.addEventListener("pointerdown", onPointerDown);

    let io: IntersectionObserver | null = null;
    if ("IntersectionObserver" in window) {
      io = new IntersectionObserver((entries) => {
        ioReady = true;
        s.visible = entries[0].isIntersecting;
        if (s.visible) { measure(); loop(); }
      });
      io.observe(nav);
    }
    const onVis = () => { if (!document.hidden) loop(); };
    document.addEventListener("visibilitychange", onVis);

    let ro: ResizeObserver | null = null;
    if ("ResizeObserver" in window) {
      let lastW = -1;
      ro = new ResizeObserver(() => {
        const w = nav.offsetWidth || 0;
        if (w !== lastW) { lastW = w; s.ready = false; measure(); }
      });
      ro.observe(nav);
    }
    const onResize = () => { s.ready = false; measure(); };
    window.addEventListener("resize", onResize);

    measure();
    const rafId = requestAnimationFrame(measure);
    const tId = window.setTimeout(measure, 160);

    return () => {
      if (s.raf) cancelAnimationFrame(s.raf);
      cancelAnimationFrame(rafId);
      window.clearTimeout(tId);
      io?.disconnect();
      ro?.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("resize", onResize);
      nav.removeEventListener("pointermove", onPointerMove);
      nav.removeEventListener("pointerleave", onPointerLeave);
      nav.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("webglcontextlost", onCtxLost);
      canvas.removeEventListener("webglcontextrestored", onCtxRestored);
      if (s.glc) {
        const ext = s.glc.gl.getExtension("WEBGL_lose_context");
        ext?.loseContext();
        s.glc = null;
      }
      fxRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* The parent moved the tab (tap, "See all", avatar) — the water
     follows, whoever set it, exactly like the source port followed the
     .active class. */
  const lastProp = useRef(current);
  useEffect(() => {
    if (lastProp.current === current) return;
    lastProp.current = current;
    fxRef.current?.setCurrent(current);
  }, [current]);

  const select = (i: number) => {
    fxRef.current?.playFx(i);
    if (i === current) fxRef.current?.rippleAtIcon(i, 0.6);
    onChangeRef.current?.(i);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const n = (current + (e.key === "ArrowRight" ? 1 : -1) + items.length) % items.length;
    itemRefs.current[n]?.focus();
    select(n);
  };

  const onItemClick = (_e: MouseEvent<HTMLButtonElement>, i: number) => select(i);

  return (
    <nav
      ref={navRef}
      aria-label={ariaLabel}
      className={`nimbus-nav ${variant === "tabs" ? "nimbus-tabs" : ""} ${className}`}
      data-tone="light"
      data-gl="off"
      onKeyDown={onKeyDown}
    >
      <span className="nimbus-glass" aria-hidden="true" />
      <canvas ref={canvasRef} className="nimbus-water" aria-hidden="true" />
      <span ref={dropRef} className="nimbus-drop" aria-hidden="true" />
      {items.map(({ label, icon: Icon }, i) => (
        <button
          key={label}
          ref={(el) => { itemRefs.current[i] = el; }}
          type="button"
          className={`nav-item${i === current ? " active" : ""}`}
          aria-current={i === current ? "page" : undefined}
          onClick={(e) => onItemClick(e, i)}
        >
          {Icon && (
            <span className="nv-ico" ref={(el) => { iconRefs.current[i] = el; }}>
              <Icon strokeWidth={2} focusable="false" />
            </span>
          )}
          <span className="nimbus-label">{label}</span>
        </button>
      ))}
    </nav>
  );
}

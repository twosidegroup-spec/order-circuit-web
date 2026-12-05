// Liquid Glass Button — from the button.tsx source the user supplied
// (2026-12-05). The radix Slot / cva plumbing is simplified to a plain
// <button>, but the visual recipe is the source's own: the multi-layer
// inset-shadow glass stack (light-mode values), the SVG refraction filter
// layer behind the content, and the hover grow from liquidbuttonVariants.

import * as React from "react";

const LIGHT_SHADOW =
  "0 0 6px rgba(0,0,0,0.03), 0 2px 6px rgba(0,0,0,0.08), " +
  "inset 3px 3px 0.5px -3px rgba(0,0,0,0.9), inset -3px -3px 0.5px -3px rgba(0,0,0,0.85), " +
  "inset 1px 1px 1px -0.5px rgba(0,0,0,0.6), inset -1px -1px 1px -0.5px rgba(0,0,0,0.6), " +
  "inset 0 0 6px 6px rgba(0,0,0,0.12), inset 0 0 2px 2px rgba(0,0,0,0.06), " +
  "0 0 12px rgba(255,255,255,0.15)";

/** The refraction filter definition, rendered once near the app root. */
export function GlassFilter() {
  return (
    <svg className="hidden" aria-hidden="true" style={{ display: "none" }}>
      <defs>
        <filter
          id="container-glass"
          x="0%"
          y="0%"
          width="100%"
          height="100%"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.05 0.05"
            numOctaves="1"
            seed="1"
            result="turbulence"
          />
          <feGaussianBlur in="turbulence" stdDeviation="2" result="blurredNoise" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="blurredNoise"
            scale="70"
            xChannelSelector="R"
            yChannelSelector="B"
            result="displaced"
          />
          <feGaussianBlur in="displaced" stdDeviation="4" result="finalBlur" />
          <feComposite in="finalBlur" in2="finalBlur" operator="over" />
        </filter>
      </defs>
    </svg>
  );
}

export interface LiquidButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** "xxl" is the source's default size; "lg" is a step down. */
  size?: "lg" | "xl" | "xxl";
}

const SIZES = {
  lg: { height: 44, padding: "0 24px", fontSize: 14.5 },
  xl: { height: 50, padding: "0 30px", fontSize: 15 },
  xxl: { height: 56, padding: "0 38px", fontSize: 15.5 },
} as const;

export function LiquidButton({
  className,
  size = "xxl",
  children,
  style,
  ...props
}: LiquidButtonProps) {
  const s = SIZES[size];
  return (
    <button
      data-slot="button"
      className={className}
      style={{
        position: "relative",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        whiteSpace: "nowrap",
        height: s.height,
        padding: s.padding,
        borderRadius: 999,
        border: 0,
        background: "transparent",
        color: "#1D4ED8",
        fontSize: s.fontSize,
        fontWeight: 600,
        fontFamily: "inherit",
        cursor: "pointer",
        transition: "transform .3s ease, opacity .2s ease",
        ...style,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = "scale(1.05)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = "scale(1)";
      }}
      {...props}
    >
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          zIndex: 0,
          height: "100%",
          width: "100%",
          borderRadius: 999,
          boxShadow: LIGHT_SHADOW,
          transition: "all .3s ease",
          pointerEvents: "none",
        }}
      />
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          zIndex: -1,
          height: "100%",
          width: "100%",
          overflow: "hidden",
          borderRadius: 999,
          isolation: "isolate",
          backdropFilter: 'url("#container-glass")',
          WebkitBackdropFilter: 'url("#container-glass")',
          pointerEvents: "none",
        }}
      />
      <div style={{ pointerEvents: "none", zIndex: 10, position: "relative" }}>
        {children}
      </div>
    </button>
  );
}

export default LiquidButton;

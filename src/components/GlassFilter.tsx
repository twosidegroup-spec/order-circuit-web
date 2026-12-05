// GlassFilter — the SVG displacement filter of the owner's Liquid Glass
// Button recipe (the button.tsx he supplied, 2026-12-05; the same
// #container-glass definition the original LiquidButton.tsx carried).
// Rendered ONCE near the app root; every liquid-glass button references
// it through backdrop-filter: url(#container-glass) where Chromium
// paints SVG backdrop filters, with a blur-glass fallback elsewhere
// (see --liquid-backdrop in styles.css).

export default function GlassFilter() {
  return (
    <svg aria-hidden="true" style={{ display: "none" }}>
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

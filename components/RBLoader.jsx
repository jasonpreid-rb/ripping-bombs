import { ORG } from '../lib/constants';

// Place at: components/RBLoader.jsx
//
// Branded loading animation: the Ripping Bombs logo, still, with a lens flare
// travelling around its edge. Used anywhere a page has to wait.
//
// LOGO_SRC is the only thing to change to use a different mark.
// The logo is 96px with a 22% corner radius; if you change either, the edge
// path below (EDGE) has to match — it traces that rounded square.
//
// It fades in after a short delay, so a fast load never flashes it, and with
// prefers-reduced-motion it shows just the still logo.
const LOGO_SRC = '/apple-touch-icon.png';

// Rounded-square outline of the logo (96px at 22,22 in a 140px box, r = 21),
// clockwise from the top-left corner.
const EDGE = 'M43 22 H97 A21 21 0 0 1 118 43 V97 A21 21 0 0 1 97 118 H43 A21 21 0 0 1 22 97 V43 A21 21 0 0 1 43 22 Z';
const LAP = '1.9s';

// Trail segments, longest/dimmest first. Each is a dash that ends exactly at
// the flare (dash length L, offset animated L -> L-100 around a pathLength of 100).
const TRAIL = [
  { len: 34, color: ORG, opacity: 0.22 },
  { len: 22, color: ORG, opacity: 0.45 },
  { len: 12, color: '#ff8fd0', opacity: 0.8 },
  { len: 5, color: '#ffffff', opacity: 1 },
];

const CSS = `
.rb-loader{opacity:0;animation:rb-in .35s ease .12s forwards}
.rb-loader__stage{position:relative;width:140px;height:140px}
.rb-loader__logo{position:absolute;left:22px;top:22px;width:96px;height:96px;border-radius:22%;object-fit:cover;display:block}
.rb-loader__fx{position:absolute;inset:0;width:140px;height:140px;overflow:visible;pointer-events:none}
@keyframes rb-in{to{opacity:1}}
@media (prefers-reduced-motion:reduce){
  .rb-loader__fx{display:none}
  .rb-loader{animation-duration:.01s}
}
`;

export default function RBLoader({ label = 'Loading', minHeight = '70vh' }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className="rb-loader"
      style={{ minHeight, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
    >
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className="rb-loader__stage">
        <img className="rb-loader__logo" src={LOGO_SRC} alt="" width="96" height="96" />

        <svg className="rb-loader__fx" viewBox="0 0 140 140" aria-hidden="true">
          <defs>
            <path id="rb-loader-edge" d={EDGE} />
            <filter id="rb-loader-glow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="2.6" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <radialGradient id="rb-loader-core">
              <stop offset="0" stopColor="#fff" stopOpacity="1" />
              <stop offset=".25" stopColor="#ffd6ee" stopOpacity=".9" />
              <stop offset=".6" stopColor={ORG} stopOpacity=".35" />
              <stop offset="1" stopColor={ORG} stopOpacity="0" />
            </radialGradient>
            <linearGradient id="rb-loader-streak">
              <stop offset="0" stopColor={ORG} stopOpacity="0" />
              <stop offset=".5" stopColor="#fff" stopOpacity=".95" />
              <stop offset="1" stopColor={ORG} stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Glowing trail hugging the edge of the logo */}
          <g filter="url(#rb-loader-glow)" fill="none" strokeWidth="2.6" strokeLinecap="round">
            {TRAIL.map((t) => (
              <path
                key={t.len}
                d={EDGE}
                pathLength="100"
                stroke={t.color}
                strokeOpacity={t.opacity}
                strokeDasharray={`${t.len} ${100 - t.len}`}
                strokeDashoffset={t.len}
              >
                <animate attributeName="stroke-dashoffset" from={t.len} to={t.len - 100} dur={LAP} repeatCount="indefinite" />
              </path>
            ))}
          </g>

          {/* The flare itself: bright core, soft halo and anamorphic streaks */}
          <g>
            <animateMotion dur={LAP} repeatCount="indefinite" rotate="0">
              <mpath href="#rb-loader-edge" />
            </animateMotion>
            <circle r="15" fill="url(#rb-loader-core)" />
            <ellipse rx="34" ry="1.2" fill="url(#rb-loader-streak)">
              <animate attributeName="opacity" values="1;.7;1" dur=".5s" repeatCount="indefinite" />
            </ellipse>
            <ellipse rx="1.1" ry="12" fill="#fff" opacity=".5" />
            <circle r="3.2" fill="#fff" />
          </g>
        </svg>
      </div>
    </div>
  );
}

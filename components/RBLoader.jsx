import { ORG } from '../lib/constants';

// Place at: components/RBLoader.jsx
//
// Branded loading animation: the Ripping Bombs mark on its own (no square
// behind it), still, with a lens flare travelling around the outline of each
// letter. Use it anywhere a page has to wait.
//
// The mark is traced from icon-512.png into the two vector outlines in SHAPES
// (both start at their top-left corner and run clockwise), so it needs no image
// file. It fades in after a short delay so a fast load never flashes it, and
// with prefers-reduced-motion it shows just the still logo.
const SHAPES = [
  { id: 'l', d: 'M93 165 L254 165 L234 211 L172 211 L197 258 L148 346 L95 346 L145 257 Z' },
  { id: 'r', d: 'M257 165 L418 165 L366 254 L418 346 L257 346 L277 300 L338 300 L314 255 L337 211 L277 211 Z' },
];
const LAP = '2s';

// Trail segments, longest/dimmest first. Each is a dash that ends exactly at
// the flare (dash length L, offset animated L -> L-100 over a pathLength of 100).
const TRAIL = [
  { len: 34, color: ORG, opacity: 0.3 },
  { len: 22, color: '#ff4fb4', opacity: 0.55 },
  { len: 12, color: '#ff9fd8', opacity: 0.85 },
  { len: 5, color: '#ffffff', opacity: 1 },
];

const CSS = `
.rb-loader{opacity:0;animation:rb-in .35s ease .12s forwards}
.rb-loader__stage{position:relative;width:180px;height:120px}
.rb-loader__fx{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
@keyframes rb-in{to{opacity:1}}
@media (prefers-reduced-motion:reduce){
  .rb-loader__flare{display:none}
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
        <svg className="rb-loader__fx" viewBox="60 125 392 261" aria-hidden="true">
          <defs>
            {SHAPES.map((s) => <path key={s.id} id={`rb-loader-edge-${s.id}`} d={s.d} />)}
            <filter id="rb-loader-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="5.5" result="blur" />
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

          {/* The mark */}
          {SHAPES.map((s) => <path key={s.id} d={s.d} fill={ORG} />)}

          <g className="rb-loader__flare">
            {SHAPES.map((s) => (
              <g key={s.id}>
                {/* Glowing trail hugging the outline */}
                <g filter="url(#rb-loader-glow)" fill="none" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
                  {TRAIL.map((t) => (
                    <path
                      key={t.len}
                      d={s.d}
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

                {/* The flare: bright core, soft halo and anamorphic streaks */}
                <g>
                  <animateMotion dur={LAP} repeatCount="indefinite" rotate="0">
                    <mpath href={`#rb-loader-edge-${s.id}`} />
                  </animateMotion>
                  <circle r="32" fill="url(#rb-loader-core)" />
                  <ellipse rx="74" ry="2.6" fill="url(#rb-loader-streak)">
                    <animate attributeName="opacity" values="1;.7;1" dur=".5s" repeatCount="indefinite" />
                  </ellipse>
                  <ellipse rx="2.4" ry="26" fill="#fff" opacity=".5" />
                  <circle r="7" fill="#fff" />
                </g>
              </g>
            ))}
          </g>
        </svg>
      </div>
    </div>
  );
}

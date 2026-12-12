import { useEffect, useRef } from 'react';
import { ORG } from '../lib/constants';

// Place at: components/RBLoader.jsx
//
// Branded loading animation: the Ripping Bombs mark on its own (no square
// behind it), still, with a lens flare travelling around the outline of each
// letter. Use it anywhere a page has to wait.
//
// The mark is traced from icon-512.png into the two vector outlines in SHAPES
// (both start at their top-left corner and run clockwise), so it needs no image
// file. The flare is positioned from script on every frame and stays hidden
// until its first position is set, so it can never show up anywhere but on the
// logo. It fades in after a short delay so a fast load never flashes it, and
// with prefers-reduced-motion it shows just the still logo.
const SHAPES = [
  { id: 'l', d: 'M93 165 L254 165 L234 211 L172 211 L197 258 L148 346 L95 346 L145 257 Z' },
  { id: 'r', d: 'M257 165 L418 165 L366 254 L418 346 L257 346 L277 300 L338 300 L314 255 L337 211 L277 211 Z' },
];
const LAP_MS = 2000;

// Trail segments, longest/dimmest first. Each is a dash that ends exactly at
// the flare (dash length L, offset L -> L-100 over a pathLength of 100).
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
.rb-loader__flare{visibility:hidden}
.rb-loader__streak{animation:rb-flicker .5s ease-in-out infinite}
@keyframes rb-in{to{opacity:1}}
@keyframes rb-flicker{0%,100%{opacity:1}50%{opacity:.7}}
@media (prefers-reduced-motion:reduce){
  .rb-loader{animation-duration:.01s}
}
`;

export default function RBLoader({ label = 'Loading', minHeight = '70vh' }) {
  const flareRef = useRef(null);
  const markRefs = useRef({});
  const headRefs = useRef({});
  const trailRefs = useRef({});

  useEffect(() => {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;

    const lengths = {};
    SHAPES.forEach((s) => { lengths[s.id] = markRefs.current[s.id].getTotalLength(); });

    let raf;
    let start = null;
    const tick = (now) => {
      if (start === null) start = now;
      const f = ((now - start) % LAP_MS) / LAP_MS;
      SHAPES.forEach((s) => {
        const pt = markRefs.current[s.id].getPointAtLength(f * lengths[s.id]);
        headRefs.current[s.id].setAttribute('transform', `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`);
        TRAIL.forEach((t) => {
          trailRefs.current[`${s.id}-${t.len}`].setAttribute('stroke-dashoffset', String(t.len - f * 100));
        });
      });
      // Positions are set above, so it is safe to show the flare from now on.
      if (flareRef.current) flareRef.current.style.visibility = 'visible';
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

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
          {SHAPES.map((s) => (
            <path key={s.id} d={s.d} fill={ORG} ref={(el) => { markRefs.current[s.id] = el; }} />
          ))}

          <g className="rb-loader__flare" ref={flareRef}>
            {SHAPES.map((s) => (
              <g key={s.id}>
                {/* Glowing trail hugging the outline */}
                <g filter="url(#rb-loader-glow)" fill="none" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
                  {TRAIL.map((t) => (
                    <path
                      key={t.len}
                      ref={(el) => { trailRefs.current[`${s.id}-${t.len}`] = el; }}
                      d={s.d}
                      pathLength="100"
                      stroke={t.color}
                      strokeOpacity={t.opacity}
                      strokeDasharray={`${t.len} ${100 - t.len}`}
                      strokeDashoffset={t.len}
                    />
                  ))}
                </g>

                {/* The flare: bright core, soft halo and anamorphic streaks */}
                <g ref={(el) => { headRefs.current[s.id] = el; }}>
                  <circle r="32" fill="url(#rb-loader-core)" />
                  <ellipse className="rb-loader__streak" rx="74" ry="2.6" fill="url(#rb-loader-streak)" />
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

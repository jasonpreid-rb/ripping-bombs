import { ORG } from '../lib/constants';

// Place at: components/RBLoader.jsx
//
// Branded loading animation: the Ripping Bombs logo with a spinning accent
// ring and a ball flying along a drive arc above it. Replaces plain
// "Loading…" text anywhere a page has to wait.
//
// LOGO_SRC is the only thing to change if you want a different mark —
// /apple-touch-icon.png is used because the site already ships it.
//
// It fades in after a short delay, so a fast load never flashes it, and it
// honours prefers-reduced-motion (a still logo with a gentle fade).
const LOGO_SRC = '/apple-touch-icon.png';

const CSS = `
.rb-loader{opacity:0;animation:rb-in .35s ease .12s forwards}
.rb-loader__stage{position:relative;width:240px;height:210px}
.rb-loader__arc{position:absolute;top:0;left:0;width:240px;height:120px;overflow:visible}
.rb-loader__logoWrap{position:absolute;left:50%;bottom:0;width:92px;height:92px;margin-left:-46px}
.rb-loader__ring{position:absolute;inset:-12px;border-radius:50%;
  background:conic-gradient(from 0deg,rgba(255,0,144,0) 0deg,${ORG} 300deg,rgba(255,0,144,0) 360deg);
  -webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 3px),#000 calc(100% - 2px));
  mask:radial-gradient(farthest-side,transparent calc(100% - 3px),#000 calc(100% - 2px));
  animation:rb-spin 1.1s linear infinite}
.rb-loader__logo{display:block;width:92px;height:92px;border-radius:22%;object-fit:cover;
  animation:rb-pop .6s cubic-bezier(.2,.9,.3,1.3) both,rb-glow 1.8s ease-in-out .6s infinite}
@keyframes rb-in{to{opacity:1}}
@keyframes rb-spin{to{transform:rotate(360deg)}}
@keyframes rb-pop{from{transform:scale(.6);opacity:0}to{transform:scale(1);opacity:1}}
@keyframes rb-glow{0%,100%{box-shadow:0 0 0 0 rgba(255,0,144,0)}50%{box-shadow:0 0 34px 4px rgba(255,0,144,.45)}}
@media (prefers-reduced-motion:reduce){
  .rb-loader__ring,.rb-loader__logo{animation:none}
  .rb-loader__arc{display:none}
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
        <svg className="rb-loader__arc" viewBox="0 0 240 120" aria-hidden="true">
          <path
            id="rb-loader-arc"
            d="M12 108 Q120 -38 228 108"
            fill="none"
            stroke={ORG}
            strokeOpacity=".35"
            strokeWidth="2"
            strokeDasharray="2 8"
            strokeLinecap="round"
          />
          <circle r="5" fill="#fff">
            <animateMotion dur="1.5s" repeatCount="indefinite" calcMode="spline" keyTimes="0;1" keySplines=".25 .1 .35 1">
              <mpath href="#rb-loader-arc" />
            </animateMotion>
            <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.12;.85;1" dur="1.5s" repeatCount="indefinite" />
          </circle>
        </svg>
        <div className="rb-loader__logoWrap">
          <span className="rb-loader__ring" />
          <img className="rb-loader__logo" src={LOGO_SRC} alt="" width="92" height="92" />
        </div>
      </div>
    </div>
  );
}

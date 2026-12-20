// Draws the shareable "drive result" card with the HTML Canvas API and returns
// a PNG Blob. Two formats:
//   story  - 1080x1920 (Instagram / TikTok / WhatsApp status; content kept
//            inside the platforms' top and bottom UI safe zones)
//   square - 1080x1080 (feed posts, Facebook, X, iMessage)
//
// Client-side only (needs document + canvas). Call it from an effect or a
// click handler, never during server rendering.

import { flagUrl } from './flags';

// Path of the RB icon in /public. If it can't be loaded the card draws a pink
// "RB" monogram instead, so the card still works before the real file is set.
const ICON_URL = '/badge-icon-pink-512.png';

const PINK = '#FF0090';
const WHITE = '#FFFFFF';
const MUTED = 'rgba(255,255,255,0.62)';

const DISPLAY = '"Bebas Neue", Impact, "Arial Narrow", sans-serif';
const BODY = 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

// Per-format vertical layout. Every y is a text baseline except chipY, which
// is the vertical centre of the moment chip.
const LAYOUT = {
  square: {
    w: 1080, h: 1080,
    iconY: 40, iconSize: 150,
    chipY: 215,
    distSize: 330, distY: 520,
    unitY: 596, unitSize: 40,
    nameY: 725, nameSize: 92, flagH: 56,
    rankY: 800, rankSize: 38,
    ruleY: 890, tagY: 958, tagSize: 62, urlY: 1008,
    glowY: 0.42,
  },
  story: {
    w: 1080, h: 1920,
    iconY: 240, iconSize: 196,
    chipY: 478,
    distSize: 460, distY: 880,
    unitY: 972, unitSize: 50,
    nameY: 1150, nameSize: 120, flagH: 72,
    rankY: 1228, rankSize: 48,
    ruleY: 1400, tagY: 1500, tagSize: 84, urlY: 1570,
    glowY: 0.4,
  },
};

// Fonts load lazily on the site, so ask for them before drawing. If they
// aren't available the font stacks above fall back to Impact / system sans.
async function loadFonts() {
  try {
    if (document.fonts && document.fonts.load) {
      await Promise.all([
        document.fonts.load('400 200px "Bebas Neue"'),
        document.fonts.load('600 32px Inter'),
        document.fonts.load('700 32px Inter'),
      ]);
    }
  } catch {}
}

// Draws text one character at a time so letter-spacing works in every browser
// (ctx.letterSpacing isn't supported everywhere yet). Centred on x.
function spacedCentered(ctx, text, x, y, spacing) {
  const chars = Array.from(text);
  const widths = chars.map(c => ctx.measureText(c).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1);
  let cx = x - total / 2;
  ctx.textAlign = 'left';
  chars.forEach((c, i) => {
    ctx.fillText(c, cx, y);
    cx += widths[i] + spacing;
  });
  ctx.textAlign = 'center';
}

// Like fitSize, but for text drawn with spacedCentered (extra letter-spacing).
function fitSpacedSize(ctx, text, fontFn, startSize, spacing, maxW) {
  let size = startSize;
  const n = Array.from(text).length;
  ctx.font = fontFn(size);
  while (size > 24 && ctx.measureText(text).width + spacing * (n - 1) > maxW) {
    size -= 4;
    ctx.font = fontFn(size);
  }
  return size;
}

// Shrinks the font until the text fits maxW, then returns the size used.
function fitSize(ctx, text, fontFn, startSize, maxW) {
  let size = startSize;
  ctx.font = fontFn(size);
  while (size > 24 && ctx.measureText(text).width > maxW) {
    size -= 4;
    ctx.font = fontFn(size);
  }
  return size;
}

// '#RRGGBB' (or '#RGB') + alpha -> 'rgba(...)'
function withAlpha(hex, a) {
  let h = String(hex).replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// Resolves to null (never rejects) so a missing image can't break the card.
function loadImage(src) {
  return new Promise(resolve => {
    if (!src) return resolve(null);
    const img = new Image();
    const timer = setTimeout(() => resolve(null), 4000);
    img.crossOrigin = 'anonymous';
    img.onload = () => { clearTimeout(timer); resolve(img); };
    img.onerror = () => { clearTimeout(timer); resolve(null); };
    img.src = src;
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * @param {object} o
 * @param {number} o.dist            distance in the player's display unit
 * @param {string} o.unitLabel       'YARDS' or 'METRES'
 * @param {string} o.player          player name
 * @param {string} o.categoryLabel   leaderboard view label, e.g. 'Mens Open'
 * @param {number} o.rank            rank in that view (0 = not ranked)
 * @param {number} o.total           players in that view
 * @param {string} [o.accent]        accent colour for glow, frame, unit and rank line (default brand pink)
 * @param {string} [o.rankText]      replaces the default '#<rank> IN <category>' line
 * @param {string} [o.countryCode]  flag code, e.g. 'nz' (see lib/flags.js); no flag if missing
 * @param {string} [o.flagSrc]       overrides the flag image source
 * @param {string} [o.iconSrc]       overrides the RB icon source
 * @param {string|null} o.moment     'NEW #1' | 'PERSONAL BEST' | 'TOP 10' | 'FIRST BOMB' | null
 * @param {'story'|'square'} o.format
 * @returns {Promise<Blob>}
 */
export async function renderDriveCard(o) {
  await loadFonts();
  const [iconImg, flagImg] = await Promise.all([
    loadImage(o.iconSrc || ICON_URL),
    loadImage(o.flagSrc || (o.countryCode ? flagUrl(o.countryCode) : null)),
  ]);
  const L = LAYOUT[o.format === 'story' ? 'story' : 'square'];
  const ACC = o.accent || PINK; // tier colour (gold / silver / bronze); defaults to brand pink
  const { w, h } = L;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'center';
  const cx = w / 2;
  const maxW = w - 160;

  // Background: near-black with a pink glow behind the distance
  ctx.fillStyle = '#080808';
  ctx.fillRect(0, 0, w, h);
  const glow = ctx.createRadialGradient(cx, h * L.glowY, 20, cx, h * L.glowY, w * 0.78);
  glow.addColorStop(0, withAlpha(ACC, 0.38));
  glow.addColorStop(0.55, withAlpha(ACC, 0.08));
  glow.addColorStop(1, withAlpha(ACC, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Frame
  ctx.strokeStyle = withAlpha(ACC, 0.55);
  ctx.lineWidth = 3;
  roundRect(ctx, 36, 36, w - 72, h - 72, 28);
  ctx.stroke();

  // RB icon (falls back to a pink "RB" monogram if the image isn't available)
  {
    const sz = L.iconSize, ix = cx - sz / 2, iy = L.iconY;
    ctx.save();
    roundRect(ctx, ix, iy, sz, sz, sz * 0.22);
    ctx.clip();
    if (iconImg) {
      const k = Math.min(sz / iconImg.width, sz / iconImg.height);
      const dw = iconImg.width * k, dh = iconImg.height * k;
      ctx.drawImage(iconImg, cx - dw / 2, iy + (sz - dh) / 2, dw, dh);
    } else {
      const m = Math.round(sz * 0.64), mx = cx - m / 2, my = iy + (sz - m) / 2;
      ctx.fillStyle = PINK;
      ctx.fillRect(mx, my, m, m);
      ctx.fillStyle = '#000';
      ctx.font = `${Math.round(m * 0.66)}px ${DISPLAY}`;
      ctx.textAlign = 'center';
      ctx.fillText('RB', cx, my + m * 0.72);
    }
    ctx.restore();
  }

  // Moment chip (new #1, personal best, ...)
  if (o.moment && o.moment !== 'PERSONAL BEST') {
    ctx.font = `44px ${DISPLAY}`;
    const label = o.moment;
    const chars = Array.from(label);
    const spacing = 6;
    const textW = chars.reduce((a, c) => a + ctx.measureText(c).width, 0) + spacing * (chars.length - 1);
    const chipW = textW + 72;
    const chipH = 66;
    ctx.fillStyle = ACC;
    roundRect(ctx, cx - chipW / 2, L.chipY - chipH / 2, chipW, chipH, chipH / 2);
    ctx.fill();
    ctx.fillStyle = '#000';
    spacedCentered(ctx, label, cx, L.chipY + 15, spacing);
  }

  // The distance: the one big thing on the card
  const distText = String(o.dist);
  const dSize = fitSize(ctx, distText, s => `${s}px ${DISPLAY}`, L.distSize, maxW);
  ctx.font = `${dSize}px ${DISPLAY}`;
  ctx.shadowColor = withAlpha(ACC, 0.75);
  ctx.shadowBlur = 60;
  ctx.fillStyle = WHITE;
  ctx.fillText(distText, cx, L.distY);
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'transparent';

  ctx.fillStyle = ACC;
  ctx.font = `${L.unitSize}px ${DISPLAY}`;
  spacedCentered(ctx, o.unitLabel, cx, L.unitY, 9);

  // Player, with their flag to the left of the name when we have one
  const name = String(o.player || '').toUpperCase();
  const fh = L.flagH;
  const fw = flagImg ? Math.round(fh * (flagImg.width / flagImg.height)) : 0;
  const gap = flagImg ? 24 : 0;
  const nSize = fitSize(ctx, name, s => `${s}px ${DISPLAY}`, L.nameSize, maxW - fw - gap);
  ctx.font = `${nSize}px ${DISPLAY}`;
  const nameW = ctx.measureText(name).width;
  const startX = cx - (fw + gap + nameW) / 2;
  if (flagImg) {
    const fy = L.nameY - nSize * 0.35 - fh / 2; // centred on the capital letters
    ctx.save();
    roundRect(ctx, startX, fy, fw, fh, 8);
    ctx.clip();
    ctx.drawImage(flagImg, startX, fy, fw, fh);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    roundRect(ctx, startX, fy, fw, fh, 8);
    ctx.stroke();
  }
  ctx.fillStyle = WHITE;
  ctx.textAlign = 'left';
  ctx.fillText(name, startX + fw + gap, L.nameY);
  ctx.textAlign = 'center';

  // Rank in category (or just the category when not ranked yet)
  const cat = String(o.categoryLabel || '').toUpperCase();
  if (o.rankText || o.rank > 0) {
    const line = o.rankText ? String(o.rankText).toUpperCase() : `#${o.rank} IN ${cat}`;
    const rSize = fitSize(ctx, line, s => `${s}px ${DISPLAY}`, L.rankSize, maxW);
    ctx.fillStyle = ACC;
    ctx.font = `${rSize}px ${DISPLAY}`;
    ctx.fillText(line, cx, L.rankY);
  } else if (cat) {
    ctx.fillStyle = ACC;
    ctx.font = `${L.rankSize}px ${DISPLAY}`;
    ctx.fillText(cat, cx, L.rankY);
  }

  // Footer: the challenge
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(120, L.ruleY);
  ctx.lineTo(w - 120, L.ruleY);
  ctx.stroke();

  ctx.fillStyle = WHITE;
  const tagline = 'THINK YOU CAN BEAT IT?';
  const tagSize = fitSpacedSize(ctx, tagline, s => `${s}px ${DISPLAY}`, L.tagSize, 5, maxW);
  ctx.font = `${tagSize}px ${DISPLAY}`;
  spacedCentered(ctx, tagline, cx, L.tagY, 5);
  ctx.fillStyle = PINK;
  ctx.font = `700 ${o.format === 'story' ? 44 : 34}px ${BODY}`;
  ctx.fillText('rippingbombs.com', cx, L.urlY);

  return new Promise((resolve, reject) => {
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Card render failed'))), 'image/png');
  });
}

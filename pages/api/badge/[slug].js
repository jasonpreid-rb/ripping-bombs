// pages/api/badge/[slug].js
//
// Embeddable venue leaderboard badge for venue websites, rendered via
// @vercel/og. Redesigned from the original stat-plaque version: the score
// is now the visual hero, framed as a challenge ("Beat this? ->") rather
// than a passive stat, with a LIVE indicator and the brand icon instead of
// a full wordmark.
//
// Embed snippet to hand out to venues (put on their dashboard with a copy
// button, next to where they already get their QR poster):
//
// <a href="https://www.rippingbombs.com/clubs/{slug}" target="_blank" rel="noopener">
//   <img src="https://www.rippingbombs.com/api/badge/{slug}"
//        alt="{Club Name} Long Drive Leaderboard — Ripping Bombs"
//        width="300" height="130" />
// </a>
//
// SEO note: the <a> tag is what carries backlink value. Don't let this
// become a bare <img> with no wrapping link, and don't let rel="nofollow"
// sneak in.
//
// Requires public/badge-icon-pink.png to exist (the brand icon, recolored
// neon pink #FF0090) — referenced below by absolute URL since Satori reads
// remote image URLs fine but has no access to the local filesystem.

import { createClient } from '@supabase/supabase-js';

export const config = {
  runtime: 'edge',
};

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

// Same slugify logic used in pages/clubs/[slug].jsx and
// scripts/generate-sitemap.cjs — kept in sync with both.
function toSlug(str) {
  return String(str)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-');
}

// Mirrors the sample/demo exclusion in generate-sitemap.cjs and
// lib/data.js's isSampleId() so the badge never shows a demo row as if it
// were a real club record.
function isSampleId(id) {
  return (
    Boolean(id) &&
    (/^(demo_|sim_demo_|simdemo\d+_)/i.test(id) || /^[oe]\d+$/.test(id))
  );
}

export default async function handler(req) {
  const slug = req.url.split('/api/badge/')[1]?.split('?')[0]?.split('.')[0];

  if (!slug) {
    return new Response('Not found', { status: 404 });
  }

  const { data: clubs } = await supabase
    .from('clubs')
    .select('id, customSlug, courseName, status, accountType')
    .eq('accountType', 'club')
    .eq('status', 'approved');

  const org = (clubs || []).find(
    (c) => (c.customSlug || toSlug(c.courseName)) === slug
  );

  if (!org) {
    return new Response('Not found', { status: 404 });
  }

  // Same "own entries + tagged-to-venue entries, deduped" pattern used in
  // pages/clubs/[slug].jsx.
  const { data: ownEntries } = await supabase
    .from('entries')
    .select('id, dist, player, evidence_required')
    .eq('orgId', org.id);

  const { data: venueEntries } = await supabase
    .from('entries')
    .select('id, dist, player, evidence_required')
    .eq('venueId', org.id);

  const seen = new Set();
  const entries = [...(ownEntries || []), ...(venueEntries || [])].filter((e) => {
    // Drives flagged "more evidence required" never show as the venue's best.
    if (isSampleId(e.id) || e.evidence_required || seen.has(e.id)) return false;
    seen.add(e.id);
    return true;
  });

  const best = entries.reduce(
    (top, e) => (!top || e.dist > top.dist ? e : top),
    null
  );

  const { ImageResponse } = await import('@vercel/og');

  // Render at 2x (600x260) so the badge stays sharp on retina/high-DPI screens.
  // The embed code displays it at 300x130, so the browser scales it DOWN, which
  // looks crisp; a 300x130 render scaled up on a retina screen looks soft/pixelated.
  const S = 2;
  const px = (n) => n * S;

  return new ImageResponse(
    (
      <div
        style={{
          width: px(300),
          height: px(130),
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: `${px(14)}px ${px(16)}px`,
          backgroundImage: 'linear-gradient(135deg, #0A0A0A, #241018)',
          border: `${px(2)}px solid #FF0090`,
          borderRadius: px(10),
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <img
            src="https://www.rippingbombs.com/badge-icon-pink.png"
            width={px(22)}
            height={px(22)}
          />
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: px(5),
              background: 'rgba(255,0,144,0.15)',
              borderRadius: px(20),
              padding: `${px(3)}px ${px(8)}px`,
            }}
          >
            <div style={{ width: px(6), height: px(6), borderRadius: px(3), background: '#FF0090' }} />
            <span style={{ fontSize: px(10), color: '#FF0090', fontWeight: 700, letterSpacing: 0.5 * S }}>
              LIVE
            </span>
          </div>
        </div>

        <div style={{ fontSize: px(15), color: '#cccccc' }}>{org.courseName}</div>

        {best ? (
          <div style={{ display: 'flex', alignItems: 'baseline', gap: px(6) }}>
            <span style={{ fontSize: px(36), fontWeight: 700, color: '#FF0090', lineHeight: 1 }}>
              {best.dist}
            </span>
            <span style={{ fontSize: px(14), color: '#FF0090' }}>yds</span>
            <span style={{ fontSize: px(12), color: '#888888', marginLeft: px(4) }}>
              — {best.player}
            </span>
          </div>
        ) : (
          <div style={{ fontSize: px(14), color: '#cccccc' }}>Be the first on the board</div>
        )}
      </div>
    ),
    {
      width: px(300),
      height: px(130),
    }
  );
}

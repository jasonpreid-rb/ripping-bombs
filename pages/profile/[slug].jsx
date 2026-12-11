import { cloneElement, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { supabase } from '../../lib/supabaseClient';
import { ORG, MUT, TXT, BG2, BG3, BDR, DIM, SANS, DISP, nameToSlug } from '../../lib/constants';
import { fmtDate, tier } from '../../lib/constants';
import { countryFlag, BadgePill } from '../../components/UI';
import PlayerAvatar from '../../components/PlayerAvatar';
import EntryModal from '../../components/EntryModal';

// Category thresholds: Youth <16, Senior 55+, High Handicap 15+.
// Age/Senior checks take priority so a 15-year-old is always Youth,
// never "Women High Handicap" etc.
function getCategory(entry) {
  const age = Number(entry?.age);
  const hcp = Number(entry?.hcp);
  const isFemale = entry?.gender === 'female';

  if (!Number.isNaN(age) && age < 16) return 'Youth';
  if (!Number.isNaN(age) && age >= 55) return 'Senior';
  if (isFemale) return !Number.isNaN(hcp) && hcp >= 15 ? 'Women High Handicap' : 'Women';
  return !Number.isNaN(hcp) && hcp >= 15 ? 'Men High Handicap' : 'Men';
}

// ——— Peer-group bands (age / handicap) — mirrors dashboard.jsx exactly, so a
// player's band never disagrees between their dashboard and public profile.
const AGE_BANDS = [
  { min: 0, max: 17, label: 'Under 18' },
  { min: 18, max: 24, label: '18–24' },
  { min: 25, max: 34, label: '25–34' },
  { min: 35, max: 44, label: '35–44' },
  { min: 45, max: 54, label: '45–54' },
  { min: 55, max: 64, label: '55–64' },
  { min: 65, max: 200, label: '65+' },
];

const HCP_BANDS = [
  { min: 0, max: 5, label: '0–5' },
  { min: 6, max: 10, label: '6–10' },
  { min: 11, max: 15, label: '11–15' },
  { min: 16, max: 20, label: '16–20' },
  { min: 21, max: 27, label: '21–27' },
  { min: 28, max: 54, label: '28+' },
];

function getBand(value, bands) {
  const n = Number(value);
  if (Number.isNaN(n)) return null;
  return bands.find((b) => n >= b.min && n <= b.max) || null;
}

// Same threshold as dashboard.jsx — below this, hide the rank rather than show "#1 of 1".
const MIN_BAND_SIZE = 5;

export async function getServerSideProps({ params }) {
  const { slug } = params;

  const { data: clubs } = await supabase
    .from('clubs')
    .select('*')
    .eq('accountType', 'simulator')
    .eq('status', 'approved');

  if (!clubs) return { notFound: true };

  const org = clubs.find(c => {
    if (c.customSlug && c.customSlug === slug) return true;
    const base = nameToSlug(c.fullName);
    const withId = `${base}-${c.id}`;
    return base === slug || withId === slug;
  });

  if (!org) return { notFound: true };

  // The lookup above needs the whole clubs row, but whatever goes into props
  // is embedded in the page's HTML for anyone to read — so only pass the
  // fields the profile page actually displays (never email, dob, password
  // hash, etc.). Missing values become null because Next can't serialise undefined.
  const PUBLIC_ORG_FIELDS = ['id', 'fullName', 'customSlug', 'avatarUrl', 'country', 'location', 'courseName', 'badge', 'is_founding_member', 'instagram', 'tiktok', 'twitter', 'youtube', 'simulator', 'accountType'];
  const publicOrg = Object.fromEntries(PUBLIC_ORG_FIELDS.map((k) => [k, org[k] ?? null]));

  const { data: entries } = await supabase
    .from('entries')
    .select('id, orgId, player, dist, club, hcp, age, gender, is_simulator, date, tournament, facility, evidence_required')
    .eq('orgId', org.id)
    .eq('is_simulator', true)
    .order('date', { ascending: false });

  // Drives flagged "more evidence required" are not counted on the profile (stats, best drive, ranks).
  const playerEntries = (entries || []).filter(e => !e.evidence_required);
  const personalBest = playerEntries.length
    ? [...playerEntries].sort((a, b) => Number(b.dist) - Number(a.dist))[0]
    : null;

  // Rank against the whole platform (every entry, official + simulator),
  // one personal best per account (orgId), so a player isn't out-ranked
  // by their own multiple submissions.
  let globalRank = null, globalTotal = 0, category = null, categoryRank = null, categoryTotal = 0;
  let ageGroupRank = null, ageGroupTotal = 0, ageGroupLabel = null;
  let hcpGroupRank = null, hcpGroupTotal = 0, hcpGroupLabel = null;

  if (personalBest) {
    const { data: allEntries } = await supabase
      .from('entries')
      .select('orgId, dist, gender, age, hcp, evidence_required');

    const countedEntries = (allEntries || []).filter(e => !e.evidence_required);
    if (countedEntries.length) {
      const bestByOrg = new Map();
      for (const e of countedEntries) {
        const cur = bestByOrg.get(e.orgId);
        if (!cur || Number(e.dist) > Number(cur.dist)) bestByOrg.set(e.orgId, e);
      }
      const bests = [...bestByOrg.values()];

      const sortedGlobal = [...bests].sort((a, b) => Number(b.dist) - Number(a.dist));
      globalTotal = sortedGlobal.length;
      globalRank = sortedGlobal.findIndex(e => e.orgId === org.id) + 1;
      if (globalRank === 0) globalRank = null; // this org's best wasn't in allEntries (edge case)

      category = getCategory(personalBest);
      const categoryPeers = bests.filter(e => getCategory(e) === category);
      const sortedCategory = [...categoryPeers].sort((a, b) => Number(b.dist) - Number(a.dist));
      categoryTotal = sortedCategory.length;
      categoryRank = sortedCategory.findIndex(e => e.orgId === org.id) + 1;
      if (categoryRank === 0) categoryRank = null;

      // Age Group / Handicap Group rank — narrower cuts than the main
      // category, same "one best drive per account" comparison, restricted
      // to accounts whose best-in-category entry falls in the same band as
      // this player's. Mirrors dashboard.jsx's peer-group rank exactly.
      const myAgeBand = getBand(personalBest.age, AGE_BANDS);
      const myHcpBand = getBand(personalBest.hcp, HCP_BANDS);

      if (myAgeBand) {
        const inBand = bests.filter(e => {
          const b = getBand(e.age, AGE_BANDS);
          return b && b.label === myAgeBand.label;
        });
        // Always record the band and its size, so the page can say "not enough
        // players yet" instead of wrongly claiming there is no age on file.
        ageGroupLabel = myAgeBand.label;
        ageGroupTotal = inBand.length;
        if (inBand.length >= MIN_BAND_SIZE) {
          const sortedBand = [...inBand].sort((a, b) => Number(b.dist) - Number(a.dist));
          const idx = sortedBand.findIndex(e => e.orgId === org.id);
          if (idx !== -1) ageGroupRank = idx + 1;
        }
      }

      if (myHcpBand) {
        const inBand = bests.filter(e => {
          const b = getBand(e.hcp, HCP_BANDS);
          return b && b.label === myHcpBand.label;
        });
        hcpGroupLabel = myHcpBand.label;
        hcpGroupTotal = inBand.length;
        if (inBand.length >= MIN_BAND_SIZE) {
          const sortedBand = [...inBand].sort((a, b) => Number(b.dist) - Number(a.dist));
          const idx = sortedBand.findIndex(e => e.orgId === org.id);
          if (idx !== -1) hcpGroupRank = idx + 1;
        }
      }
    }
  }

  return {
    props: {
      org: publicOrg,
      playerEntries,
      slug,
      globalRank,
      globalTotal,
      category,
      categoryRank,
      categoryTotal,
      ageGroupRank,
      ageGroupTotal,
      ageGroupLabel,
      hcpGroupRank,
      hcpGroupTotal,
      hcpGroupLabel,
    },
  };
}

function StatCard({ label, value, accent }) {
  return (
    <div style={{ background: BG3, border: `1px solid ${BDR}`, padding: '18px 20px' }}>
      <div style={{ fontFamily: SANS, fontSize: 9, fontWeight: 700, color: DIM, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 6 }}>{label}</div>
      <div style={{ fontFamily: DISP, fontSize: 28, color: accent ? ORG : TXT, letterSpacing: 0.5 }}>{value}</div>
    </div>
  );
}

function FoundingBadge() {
  return (
    <span title="One of the first 50 members to join Ripping Bombs" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: 'linear-gradient(135deg, #78350f, #92400e)', color: '#fbbf24', border: '1px solid #b45309', borderRadius: 20, padding: '2px 10px', fontFamily: SANS, fontSize: 11, fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase', whiteSpace: 'nowrap', cursor: 'help' }}>
      ★ Founding Member
    </span>
  );
}

function SimulatorBadge() {
  return (
    <span style={{ background: 'rgba(139,92,246,0.15)', color: '#a78bfa', border: '1px solid rgba(139,92,246,0.3)', borderRadius: 20, padding: '2px 10px', fontFamily: SANS, fontSize: 11, fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase', whiteSpace: 'nowrap' }}>
      Simulator
    </span>
  );
}

// Standalone hero strip for global rank — mirrors the dashboard's RankStrip
function RankStrip({ rank, total, category }) {
  if (!rank) return null;
  // A "Top X%" badge only means something with a reasonable number of players;
  // with a handful it reads oddly (e.g. "Top 100%" for last of 4).
  const MIN_PLAYERS_FOR_PERCENTILE = 10;
  const percentile = total >= MIN_PLAYERS_FOR_PERCENTILE ? Math.round((rank / total) * 100) : null;
  return (
    <div style={{
      background: 'linear-gradient(135deg, rgba(255,0,144,0.14), rgba(255,0,144,0.03))',
      border: '1px solid rgba(255,0,144,0.35)',
      padding: '20px 24px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: 12,
      marginBottom: 24,
    }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
        <span style={{ fontFamily: DISP, fontSize: 42, color: ORG, letterSpacing: 0.5, lineHeight: 1 }}>#{rank}</span>
        <span style={{ fontFamily: SANS, fontSize: 14, fontWeight: 700, color: TXT, textTransform: 'uppercase', letterSpacing: 1 }}>Global Rank</span>
        {category && (
          <span style={{ background: 'rgba(255,255,255,0.08)', color: MUT, border: `1px solid ${BDR}`, borderRadius: 20, padding: '3px 11px', fontFamily: SANS, fontSize: 11, fontWeight: 600, letterSpacing: 0.5 }}>
            {category}
          </span>
        )}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        {percentile != null && (
          <span style={{ background: 'rgba(255,0,144,0.16)', color: ORG, border: '1px solid rgba(255,0,144,0.3)', borderRadius: 20, padding: '4px 12px', fontFamily: SANS, fontSize: 12, fontWeight: 700, letterSpacing: 0.5 }}>
            Top {percentile}% globally
          </span>
        )}
        {total > 0 && (
          <span style={{ fontFamily: SANS, fontSize: 12, color: MUT }}>of {total.toLocaleString()} players worldwide</span>
        )}
      </div>
    </div>
  );
}

// Peer-group rank strip — Age Group and Handicap Group ranks, mirrors
// dashboard.jsx's PeerGroupRankStrip so the two surfaces feel like one product.
function PeerGroupRankStrip({ show, ageGroupRank, ageGroupTotal, ageGroupLabel, hcpGroupRank, hcpGroupTotal, hcpGroupLabel }) {
  if (!show) return null;
  return (
    <div style={{
      background: BG2,
      border: `1px solid ${BDR}`,
      padding: '20px 24px',
      display: 'flex',
      flexWrap: 'wrap',
      gap: 24,
      marginBottom: 32,
    }}>
      <PeerGroupColumn
        label="Age Group Rank" rank={ageGroupRank} total={ageGroupTotal} tag={ageGroupLabel && `Age ${ageGroupLabel}`}
        muted={ageGroupLabel && ageGroupTotal < MIN_BAND_SIZE
          ? `Ranking starts at ${MIN_BAND_SIZE} players aged ${ageGroupLabel} — ${ageGroupTotal} so far`
          : 'No age on file'} />
      <PeerGroupColumn
        label="Handicap Group Rank" rank={hcpGroupRank} total={hcpGroupTotal} tag={hcpGroupLabel && `${hcpGroupLabel} Handicap`}
        muted={hcpGroupLabel && hcpGroupTotal < MIN_BAND_SIZE
          ? `Ranking starts at ${MIN_BAND_SIZE} players with a ${hcpGroupLabel} handicap — ${hcpGroupTotal} so far`
          : 'No handicap on file'} />
    </div>
  );
}

function PeerGroupColumn({ label, rank, total, tag, muted }) {
  const percentile = rank && total ? Math.round((rank / total) * 100) : null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 160 }}>
      <div style={{ fontFamily: SANS, fontSize: 9, fontWeight: 700, color: DIM, letterSpacing: 1.5, textTransform: 'uppercase' }}>{label}</div>
      {rank ? (
        <>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontFamily: DISP, fontSize: 26, color: TXT, letterSpacing: 0.5 }}>#{rank}</span>
            {total > 0 && <span style={{ fontFamily: SANS, fontSize: 11, color: DIM }}>of {total}</span>}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {tag && (
              <span style={{ background: 'rgba(255,255,255,0.08)', color: MUT, border: `1px solid ${BDR}`, borderRadius: 20, padding: '2px 9px', fontFamily: SANS, fontSize: 10, fontWeight: 600, letterSpacing: 0.3 }}>
                {tag}
              </span>
            )}
            {percentile != null && (
              <span style={{ fontFamily: SANS, fontSize: 10, color: DIM }}>Top {percentile}%</span>
            )}
          </div>
        </>
      ) : (
        <div style={{ fontFamily: SANS, fontSize: 12, color: DIM }}>{muted}</div>
      )}
    </div>
  );
}

// ——— Social follow buttons ———
// Handles are free text on the dashboard: people type "@name", "name" or a full
// profile URL. resolveSocial() turns any of those into a safe https link plus a
// clean display handle, and returns null for anything that isn't on the
// expected domain (so a pasted "javascript:" or unrelated link never renders).
const SOCIAL_PLATFORMS = [
  { key: 'instagram', label: 'Instagram', domains: ['instagram.com'], base: 'https://instagram.com/', prefix: '' },
  { key: 'tiktok',    label: 'TikTok',    domains: ['tiktok.com'],    base: 'https://tiktok.com/@',    prefix: '' },
  { key: 'twitter',   label: 'X',         domains: ['x.com', 'twitter.com'], base: 'https://x.com/',   prefix: '' },
  { key: 'youtube',   label: 'YouTube',   domains: ['youtube.com'],   base: 'https://youtube.com/@',   prefix: '' },
];

function resolveSocial(platform, raw) {
  const value = (raw || '').trim();
  if (!value) return null;
  const looksLikeUrl = /^https?:\/\//i.test(value) || /^(www\.)?[a-z0-9-]+\.[a-z]{2,}\//i.test(value);
  if (looksLikeUrl) {
    try {
      const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
      const host = url.hostname.replace(/^www\./, '').replace(/^m\./, '');
      if (!platform.domains.some((d) => host === d)) return null;
      const last = url.pathname.split('/').filter(Boolean).pop() || '';
      const handle = last.replace(/^@/, '');
      return { href: `https://${url.hostname}${url.pathname}`, handle: handle || platform.label };
    } catch (e) {
      return null;
    }
  }
  const handle = value.replace(/^@/, '').replace(/[^\w.\-]/g, '');
  if (!handle) return null;
  return { href: `${platform.base}${handle}`, handle };
}

const SOCIAL_ICONS = {
  instagram: (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  ),
  tiktok: (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
      <path d="M16.6 5.8A4.3 4.3 0 0 1 15.5 3h-3.1v12.3a2.6 2.6 0 1 1-2.6-2.6c.3 0 .5 0 .7.1V9.6a5.7 5.7 0 1 0 5 5.7V9a7.4 7.4 0 0 0 4.3 1.4V7.3a4.3 4.3 0 0 1-3.2-1.5z" />
    </svg>
  ),
  twitter: (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
      <path d="M17.8 3h3.1l-6.8 7.7L22 21h-6.3l-4.9-6.4L5.2 21H2.1l7.3-8.3L2 3h6.4l4.4 5.9L17.8 3zm-1.1 16.2h1.7L7.4 4.7H5.6l11.1 14.5z" />
    </svg>
  ),
  youtube: (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true">
      <path d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 0 0 2.4 7.2C2 8.8 2 12 2 12s0 3.2.4 4.8a2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8c.4-1.6.4-4.8.4-4.8s0-3.2-.4-4.8zM10 15V9l5.2 3L10 15z" />
    </svg>
  ),
};

function SocialFollowButtons({ org }) {
  const links = SOCIAL_PLATFORMS
    .map((p) => ({ platform: p, resolved: resolveSocial(p, org[p.key]) }))
    .filter((l) => l.resolved);
  if (!links.length) return null;

  const firstName = (org.fullName || '').trim().split(/\s+/)[0];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}>
      <style>{`
        .rb-follow-btn { display:inline-flex; align-items:center; gap:8px; padding:9px 14px; border:1px solid ${ORG}; border-radius:4px; background:rgba(255,0,144,0.08); color:${TXT}; font-family:${SANS}; font-size:13px; font-weight:700; letter-spacing:0.3px; text-decoration:none; white-space:nowrap; transition:background .15s, color .15s, transform .15s; }
        .rb-follow-btn svg { color:${ORG}; transition:color .15s; }
        .rb-follow-btn:hover, .rb-follow-btn:focus-visible { background:${ORG}; color:#000; transform:translateY(-1px); outline:none; }
        .rb-follow-btn:hover svg, .rb-follow-btn:focus-visible svg { color:#000; }
      `}</style>
      <span style={{ fontFamily: SANS, fontSize: 11, fontWeight: 700, letterSpacing: 1.2, textTransform: 'uppercase', color: MUT }}>
        Follow {firstName || 'me'}
      </span>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 }}>
        {links.map(({ platform, resolved }) => (
          <a
            key={platform.key}
            className="rb-follow-btn"
            href={resolved.href}
            target="_blank"
            rel="noopener noreferrer"
            title={`${platform.label} — @${resolved.handle}`}
            aria-label={`Follow ${org.fullName} on ${platform.label}`}
          >
            {SOCIAL_ICONS[platform.key]}
            <span>{platform.label}</span>
          </a>
        ))}
      </div>
    </div>
  );
}

export default function PlayerProfile({ org, playerEntries, globalRank, globalTotal, category, categoryRank, categoryTotal, ageGroupRank, ageGroupTotal, ageGroupLabel, hcpGroupRank, hcpGroupTotal, hcpGroupLabel }) {
  // Which drive's detail popup (with the evidence photo) is open. The photo is
  // fetched by the popup itself when it opens, so it isn't part of the page data.
  const [openEntry, setOpenEntry] = useState(null);
  const sorted = [...playerEntries].sort((a, b) => Number(b.dist) - Number(a.dist));
  const best = sorted[0];
  const avgDist = playerEntries.length
    ? Math.round(playerEntries.reduce((sum, e) => sum + Number(e.dist), 0) / playerEntries.length)
    : null;

  // Header facts come from the most recent drive (hcp/age are stored per drive).
  const latestDrive = [...playerEntries].sort((a, b) => new Date(b.date) - new Date(a.date))[0];
  const hdrHcp = latestDrive && latestDrive.hcp !== null && latestDrive.hcp !== undefined && latestDrive.hcp !== '' ? Number(latestDrive.hcp) : null;
  const hdrAge = latestDrive && latestDrive.age ? Number(latestDrive.age) : null;
  const factChip = { background: BG3, border: `1px solid ${BDR}`, padding: '3px 10px', fontFamily: SANS, fontSize: 12, fontWeight: 600, color: MUT, whiteSpace: 'nowrap' };

  const profileName = org.fullName;
  const metaDesc = `${profileName}'s golf drive stats on Ripping Bombs. Personal best: ${best ? best.dist + ' yds' : 'N/A'}. ${playerEntries.length} recorded drives.`;
  const hasSocials = SOCIAL_PLATFORMS.some((p) => resolveSocial(p, org[p.key]));
  const canonicalUrl = `https://www.rippingbombs.com/profile/${org.customSlug || nameToSlug(org.fullName)}`;

  const sameAs = SOCIAL_PLATFORMS.map((p) => resolveSocial(p, org[p.key])?.href).filter(Boolean);

  const personSchema = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: profileName,
    url: canonicalUrl,
    description: metaDesc,
    ...(org.location && { homeLocation: { '@type': 'Place', name: org.location } }),
    ...(sameAs.length && { sameAs }),
    ...(best && {
      knowsAbout: 'Golf',
      additionalProperty: [
        { '@type': 'PropertyValue', name: 'Personal Best Drive', value: `${best.dist} yards` },
        { '@type': 'PropertyValue', name: 'Total Drives', value: playerEntries.length },
        ...(avgDist ? [{ '@type': 'PropertyValue', name: 'Average Drive', value: `${avgDist} yards` }] : []),
        ...(globalRank ? [{ '@type': 'PropertyValue', name: 'Global Rank', value: `#${globalRank} of ${globalTotal}` }] : []),
        ...(categoryRank ? [{ '@type': 'PropertyValue', name: `${category} Rank`, value: `#${categoryRank} of ${categoryTotal}` }] : []),
        ...(ageGroupRank ? [{ '@type': 'PropertyValue', name: `Age ${ageGroupLabel} Rank`, value: `#${ageGroupRank} of ${ageGroupTotal}` }] : []),
        ...(hcpGroupRank ? [{ '@type': 'PropertyValue', name: `${hcpGroupLabel} Handicap Rank`, value: `#${hcpGroupRank} of ${hcpGroupTotal}` }] : []),
      ],
    }),
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://www.rippingbombs.com/' },
      { '@type': 'ListItem', position: 2, name: 'Leaderboard', item: 'https://www.rippingbombs.com/leaderboard' },
      { '@type': 'ListItem', position: 3, name: profileName, item: canonicalUrl },
    ],
  };

  return (
    <>
      <Head>
        <title>{`${profileName} - Golf Drive Stats | Ripping Bombs`}</title>
        <meta name="description" content={metaDesc} />
        <link key="canonical" rel="canonical" href={canonicalUrl} />
        <meta property="og:type" content="profile" />
        <meta property="og:url" content={canonicalUrl} />
        <meta property="og:title" content={`${profileName} - Golf Drive Stats | Ripping Bombs`} />
        <meta property="og:description" content={metaDesc} />
        <meta property="og:site_name" content="Ripping Bombs" />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content={`${profileName} - Golf Drive Stats`} />
        <meta name="twitter:description" content={metaDesc} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(personSchema) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
        />
      </Head>

      <div style={{ padding: '28px 18px 80px', maxWidth: 900, margin: '0 auto' }}>

        {/* Header — mirrors the player dashboard header layout */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16, marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16 }}>
            <PlayerAvatar fullName={org.fullName} avatarUrl={org.avatarUrl} size={72} />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 6 }}>
                {org.country && (
                  <span title={org.country} style={{ display: 'inline-flex', alignItems: 'center' }}>
                    {cloneElement(countryFlag(org.country), { style: { width: 'clamp(38px,6.5vw,58px)', height: 'clamp(28px,5vw,42px)', objectFit: 'cover', borderRadius: 4, display: 'block' } })}
                  </span>
                )}
                <h1 style={{ margin: 0, fontFamily: DISP, fontSize: 'clamp(28px,5vw,42px)', color: TXT, letterSpacing: 0.5, lineHeight: 1 }}>
                  {profileName}
                </h1>
                {org.is_founding_member && <FoundingBadge />}
                {org.badge === 'simulator' && <SimulatorBadge />}
                {org.badge && org.badge !== 'simulator' && <BadgePill badge={org.badge} />}
              </div>
              {(org.location || org.simulator) && (
                <p style={{ margin: 0, fontFamily: SANS, fontSize: 13, color: MUT }}>
                  {[org.location, org.simulator].filter(Boolean).join(' · ')}
                </p>
              )}
              {((hdrHcp !== null && !Number.isNaN(hdrHcp)) || (hdrAge !== null && !Number.isNaN(hdrAge))) && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                  {hdrHcp !== null && !Number.isNaN(hdrHcp) && <span style={factChip}>HCP {hdrHcp}</span>}
                  {hdrAge !== null && !Number.isNaN(hdrAge) && <span style={factChip}>Age {hdrAge}</span>}
                </div>
              )}
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 14 }}>
            {hasSocials && <SocialFollowButtons org={org} />}
            <Link href="/leaderboard" style={{ background: 'transparent', border: `1px solid ${BDR}`, color: TXT, padding: '10px 16px', fontFamily: SANS, fontSize: 13, textDecoration: 'none' }}>
              View Leaderboard
            </Link>
          </div>
        </div>

        {/* Global rank — standalone hero strip, same as the dashboard */}
        <RankStrip rank={globalRank} total={globalTotal} category={category} />

        {/* Peer-group ranks — narrower, more attainable cuts than the strip above */}
        <PeerGroupRankStrip
          show={!!globalRank}
          ageGroupRank={ageGroupRank}
          ageGroupTotal={ageGroupTotal}
          ageGroupLabel={ageGroupLabel}
          hcpGroupRank={hcpGroupRank}
          hcpGroupTotal={hcpGroupTotal}
          hcpGroupLabel={hcpGroupLabel}
        />

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10, marginBottom: 32 }}>
          <StatCard label="Personal Best" value={best ? `${best.dist} yds` : '-'} accent />
          <StatCard label="Avg Distance"  value={avgDist ? `${avgDist} yds` : '-'} />
          <StatCard label="Total Drives"  value={playerEntries.length || '-'} />
          {best && <StatCard label="Best Tier" value={tier(best.dist)} />}
        </div>

        <div>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
            <div style={{ fontFamily: SANS, fontSize: 10, fontWeight: 700, letterSpacing: 2, color: DIM, textTransform: 'uppercase' }}>Drive History</div>
            {playerEntries.length > 0 && (
              <div style={{ fontFamily: SANS, fontSize: 12, color: MUT }}>Tap a drive to see its details and proof photo</div>
            )}
          </div>
          {playerEntries.length === 0 ? (
            <div style={{ fontFamily: SANS, fontSize: 13, color: DIM, padding: '32px 0' }}>No drives recorded yet.</div>
          ) : (
            <div style={{ border: `1px solid ${BDR}`, background: BG2, overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 600 }}>
                <thead>
                  <tr>
                    {['Date', 'Distance', 'Club', 'HCP', 'Age', 'Gender', 'Event', 'Tier', ''].map(col => (
                      <th key={col} style={{ padding: '10px 14px', fontFamily: SANS, fontSize: 9, fontWeight: 700, color: DIM, letterSpacing: 1.2, textTransform: 'uppercase', textAlign: 'left', borderBottom: `2px solid ${BDR}` }}>
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((e, i) => (
                    <tr
                      key={e.id}
                      onClick={() => setOpenEntry(e)}
                      onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); setOpenEntry(e); } }}
                      tabIndex={0}
                      role="button"
                      title="View drive details and proof photo"
                      onMouseEnter={(ev) => { ev.currentTarget.style.background = 'rgba(255,0,144,0.10)'; }}
                      onMouseLeave={(ev) => { ev.currentTarget.style.background = 'transparent'; }}
                      style={{ borderBottom: `1px solid ${BDR}`, cursor: 'pointer', transition: 'background .12s ease' }}>
                      <td style={{ padding: '11px 14px', fontFamily: SANS, fontSize: 12, color: DIM }}>{fmtDate(e.date)}</td>
                      <td style={{ padding: '11px 14px' }}>
                        <span style={{ fontFamily: DISP, fontSize: 18, color: i === 0 ? ORG : TXT }}>{e.dist}</span>
                        <span style={{ fontFamily: SANS, fontSize: 10, color: DIM, marginLeft: 3 }}>yds</span>
                      </td>
                      <td style={{ padding: '11px 14px', fontFamily: SANS, fontSize: 12, color: MUT }}>{e.club || '-'}</td>
                      <td style={{ padding: '11px 14px', fontFamily: SANS, fontSize: 12, color: MUT }}>{e.hcp}</td>
                      <td style={{ padding: '11px 14px', fontFamily: SANS, fontSize: 12, color: MUT }}>{e.age}</td>
                      <td style={{ padding: '11px 14px', fontFamily: SANS, fontSize: 12, color: MUT }}>{e.gender === 'female' ? 'Female' : 'Male'}</td>
                      <td style={{ padding: '11px 14px', fontFamily: SANS, fontSize: 12, color: DIM }}>{e.tournament || '-'}</td>
                      <td style={{ padding: '11px 14px', fontFamily: SANS, fontSize: 10, fontWeight: 600, color: ORG }}>{tier(e.dist)}</td>
                      <td style={{ padding: '11px 14px', fontFamily: SANS, fontSize: 11, fontWeight: 700, color: ORG, whiteSpace: 'nowrap', textAlign: 'right' }}>View proof →</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {openEntry && (
          <EntryModal entry={openEntry} org={org} onClose={() => setOpenEntry(null)} cvt={(d) => d} unitLbl="yds" hideProfileLink />
        )}

        <div style={{ marginTop: 40, borderTop: `1px solid ${BDR}`, paddingTop: 28, display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start' }}>
          <div style={{ fontFamily: SANS, fontSize: 12, color: DIM }}>Want your drives on the global leaderboard?</div>
          <Link href="/register" style={{ fontFamily: SANS, fontWeight: 700, fontSize: 12, color: ORG, textDecoration: 'none', border: `1px solid ${ORG}`, padding: '10px 20px', letterSpacing: 0.5 }}>
            REGISTER FREE
          </Link>
        </div>

      </div>
    </>
  );
}

import { useEffect, useState, useRef, cloneElement } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import Head from 'next/head';
import { supabase } from '../lib/supabaseClient';
import { db, CLUBS_SAFE_COLUMNS } from '../lib/data';
import PlayerAvatar from '../components/PlayerAvatar';
import RBLoader from '../components/RBLoader';
import { getVenueEvents } from '../lib/events';
import { countryFlag } from '../components/UI';
import { COUNTRIES, SANS } from '../lib/constants';
import { viewForEntry, playerKeyOf, bestDistByPlayer } from '../lib/categories';
import SeasonChaseCard, { SeasonChaseSkeleton, SeasonTeaserCard } from '../components/SeasonChaseCard';
import {
  CHAMPIONSHIP_LIVE, SEASON_YEAR, CHAMPIONSHIP_CATEGORIES, POINTS_TABLE, POINTS_FLOOR,
  buildChampionships, currentChampionshipIndex, computeStandings,
} from '../lib/championship';
import { buildChase, toMs } from '../lib/playerChase';

// Loaded only when they're actually shown, so they stay out of the first
// download: the edit-profile uploaders, the events section (venues, collapsed)
// and the invites list.
const AvatarUploader = dynamic(() => import('../components/AvatarUploader'), { ssr: false });
const SponsorLogoUploader = dynamic(() => import('../components/SponsorLogoUploader'), { ssr: false });
const VenueEventsSection = dynamic(() => import('../components/VenueEventsSection'), { ssr: false });
const PlayerEventInvites = dynamic(() => import('../components/PlayerEventInvites'), { ssr: false });

const ORG = '#FF0090';
const TXT = '#f0f0f0';
const MUT = '#888';
const BG2 = '#161616';
const BG3 = '#1e1e1e';
const BDR = '#2a2a2a';
const DIM = '#555';

// Every Supabase read goes through q() so a slow or stalled request can never
// leave the page hanging: after QUERY_TIMEOUT_MS it resolves with an error
// instead, and the page carries on without that one piece of data.
const QUERY_TIMEOUT_MS = 12000;
function q(builder, label) {
  const timeout = new Promise((resolve) => setTimeout(() => resolve({ data: null, error: { message: 'timed out' } }), QUERY_TIMEOUT_MS));
  return Promise.race([Promise.resolve(builder), timeout])
    .then((res) => { if (res && res.error) console.warn(`[dashboard] ${label} failed:`, res.error.message); return res || { data: null, error: { message: 'no response' } }; })
    .catch((err) => { console.warn(`[dashboard] ${label} threw:`, err); return { data: null, error: err }; });
}

// Global averages by category (yards) — used for vs-average comparisons
// Keyed by the category ids in lib/categories.js. Rough figures carried over from the old
// categories; Bomb Squad and 13 & Under have no average yet, so no vs-average bar shows for them.
const GLOBAL_AVGS = {
  men:     245,
  women:   185,
  youth:   200,
};

function nameToSlug(name) {
  return (name || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

const avg = (arr) => arr.length ? Math.round(arr.reduce((s, v) => s + v, 0) / arr.length) : null;
const fmt = (n) => n == null ? '—' : `${n} yds`;
const fmtDate = (str) => str ? new Date(str).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

// Categories come from lib/categories.js (single source of truth): bomb400, bomb300, men
// (Men's Open), women, under12 (13 & Under), youth (14-16). Bomb Squad is based on a
// player's LONGEST drive, so pass `bestMap` (from bestDistByPlayer) whenever the entry
// isn't already that player's longest drive; without it the drive's own distance is used.
function getCategory(entry, bestMap) {
  const best = bestMap ? bestMap.get(playerKeyOf(entry)) : undefined;
  return viewForEntry({ ...entry, gender: (entry.gender || '').toLowerCase() }, best).id;
}

function getCategoryLabel(cat) {
  return {
    bomb400: 'Bomb Squad 400+',
    bomb300: 'Bomb Squad 300+',
    men: "Men's Open",
    women: 'Women',
    under12: '13 & Under',
    youth: 'Youth (14–16)',
  }[cat] || 'All';
}

// Category normally comes from a player's own drive submission (age/hcp/gender
// are collected on the /submit form). A brand-new account — especially via
// Google sign-up, which collects neither — has no submissions yet, so there's
// nothing to derive a category from. This approximates one from profile-level
// gender + date of birth instead. Men start in Men's Open until a drive of
// 300+ yards moves them up to Bomb Squad.
function getCategoryFromProfile(club) {
  if (!club?.dob) return null;
  const ageMs = Date.now() - new Date(club.dob).getTime();
  const age = Math.floor(ageMs / (365.25 * 24 * 60 * 60 * 1000));
  if ((club.gender || '').toLowerCase() === 'female') return 'women';
  if (age <= 13) return 'under12';
  if (age <= 16) return 'youth';
  return 'men';
}

// ——— Peer-group bands (age / handicap) — narrower cuts than the six main
// categories, used for the "Age Group Rank" / "Handicap Group Rank" cards.
// A smaller pool means a more attainable, more frequently-changing rank,
// which is the point: it gives players something closer than #1,247
// globally to chase.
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

// Minimum other accounts required in a band before it's worth showing a rank —
// "#1 of 1" isn't a rank worth boasting about, so these fall back to a muted
// "not enough golfers yet" state instead (same pattern as venue composite rank).
const MIN_BAND_SIZE = 5;

// ——— Weekly leaderboard helpers (Monday-start week) ———

function getWeekStart(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay(); // 0=Sun, 1=Mon, ...
  const diff = (day === 0 ? -6 : 1) - day; // shift back to Monday
  d.setDate(d.getDate() + diff);
  return d;
}

function getWeekEnd(weekStart) {
  const d = new Date(weekStart);
  d.setDate(d.getDate() + 7);
  return d;
}

function fmtWeekRange(weekStart, weekEnd) {
  const end = new Date(weekEnd);
  end.setDate(end.getDate() - 1); // display inclusive last day (Sunday)
  const opts = { day: 'numeric', month: 'short' };
  return `${weekStart.toLocaleDateString('en-GB', opts)} – ${end.toLocaleDateString('en-GB', opts)}`;
}

function daysUntilWeekReset(weekEnd) {
  const ms = weekEnd.getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / 86400000));
}

// ——— Components ———

function StatCard({ label, value, accent, sub }) {
  return (
    <div style={{ background: BG2, border: `1px solid ${BDR}`, borderRadius: 10, padding: '1.25rem 1rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
      <span style={{ fontSize: '1.7rem', fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1, color: accent ? ORG : TXT }}>{value}</span>
      <span style={{ fontSize: '0.7rem', color: MUT }}>{label}</span>
      {sub && <span style={{ fontSize: '0.72rem', color: ORG, marginTop: 2 }}>{sub}</span>}
    </div>
  );
}

function FoundingBadge() {
  return (
    <span title="One of the first 50 members to join Ripping Bombs" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: 'linear-gradient(135deg, #78350f, #92400e)', color: '#fbbf24', border: '1px solid #b45309', borderRadius: 20, padding: '2px 10px', fontSize: '0.68rem', fontWeight: 600, whiteSpace: 'nowrap', cursor: 'help' }}>
      ★ Founding Member
    </span>
  );
}

function ProfileModal({ club, onSave, onClose, onAvatarUploaded, onSponsorLogoUploaded }) {
  const [form, setForm] = useState({
    fullName: club?.fullName || '',
    email: club?.email || '',
    location: club?.location || '',
    country: (club?.country || '').toUpperCase(),
    position: club?.position || '',
    gender: club?.gender || '',
    dob: club?.dob || '',
    instagram: club?.instagram || '',
    tiktok: club?.tiktok || '',
    twitter: club?.twitter || '',
    youtube: club?.youtube || '',
    facebook: club?.facebook || '',
    website: club?.website || '',
    customSlug: club?.customSlug || '',
    sponsorName: club?.sponsorName || '',
    sponsorLink: club?.sponsorLink || '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const handleSave = async () => {
    setSaving(true);
    setError('');
    const err = await onSave(form);
    setSaving(false);
    if (err) setError(err);
  };
  const inputStyle = { width: '100%', boxSizing: 'border-box', background: BG3, border: `1px solid ${BDR}`, borderRadius: 6, padding: '0.6rem 0.8rem', color: TXT, fontSize: '0.9rem', outline: 'none' };
  const labelStyle = { fontSize: '0.72rem', color: MUT, marginTop: 8, display: 'block' };
  const isSimulator = club?.accountType === 'simulator';
  const isClub = club?.accountType === 'club';
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 999, padding: '1rem' }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: BG2, border: `1px solid ${BDR}`, borderRadius: 14, padding: '2rem', width: '100%', maxWidth: 420, display: 'flex', flexDirection: 'column', gap: 8, maxHeight: '90vh', overflowY: 'auto' }}>
        <h2 style={{ margin: '0 0 8px', fontSize: '1.1rem', fontWeight: 700 }}>Edit Profile</h2>

        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 4 }}>
          <PlayerAvatar fullName={club?.fullName} avatarUrl={club?.avatarUrl} size={56} />
          <div style={{ flex: 1 }}>
            <div style={labelStyle}>Profile Photo</div>
            <AvatarUploader orgId={club?.id} onUploadSuccess={onAvatarUploaded} />
          </div>
        </div>

        <label style={labelStyle}>Full Name</label>
        <input style={inputStyle} value={form.fullName} onChange={(e) => set('fullName', e.target.value)} placeholder="Your name" />
        <label style={labelStyle}>Email</label>
        <input style={inputStyle} type="email" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="you@example.com" />
        <div style={{ fontSize: '0.72rem', color: DIM, marginTop: -4, marginBottom: 4 }}>
          This is what you use to log in. If you originally signed up with Google, changing this won't change which Google account signs you in.
        </div>
        <label style={labelStyle}>Location</label>
        <input style={inputStyle} value={form.location} onChange={(e) => set('location', e.target.value)} placeholder="City, Country" />
        <label style={labelStyle}>Country</label>
        <select style={inputStyle} value={form.country} onChange={(e) => set('country', e.target.value)}>
          <option value="">Select your country…</option>
          {(COUNTRIES || []).map((c) => (
            <option key={c.code} value={String(c.code).toUpperCase()}>{c.name}</option>
          ))}
        </select>
        <div style={{ fontSize: '0.72rem', color: DIM, marginTop: -4, marginBottom: 4 }}>
          Shows your flag next to your name on the leaderboard and your profile, and sets your country rank.
        </div>
        <label style={labelStyle}>Position / Role</label>
        <input style={inputStyle} value={form.position} onChange={(e) => set('position', e.target.value)} placeholder="e.g. Club Manager" />
        {isClub && (
          <>
            <div style={{ borderTop: `1px solid ${BDR}`, marginTop: 8, paddingTop: 12 }}>
              <div style={{ fontSize: '0.7rem', color: MUT, marginBottom: 4 }}>TV Display URL</div>
            </div>
            <label style={labelStyle}>Custom URL</label>
            <div style={{ display: 'flex', alignItems: 'center', background: BG3, border: `1px solid ${BDR}`, borderRadius: 6, paddingLeft: '0.8rem', overflow: 'hidden' }}>
              <span style={{ fontSize: '0.78rem', color: DIM, whiteSpace: 'nowrap' }}>rippingbombs.com/venue-display/</span>
              <input
                style={{ flex: 1, minWidth: 0, background: 'transparent', border: 'none', padding: '0.6rem 0.6rem 0.6rem 0', color: TXT, fontSize: '0.85rem', outline: 'none' }}
                value={form.customSlug}
                onChange={(e) => set('customSlug', e.target.value.toLowerCase().replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-'))}
                placeholder={nameToSlug(club?.courseName || form.fullName) || 'your-venue'}
              />
            </div>
            <div style={{ fontSize: '0.72rem', color: DIM, marginTop: 4 }}>
              This is the link you'll open on your venue's TV. Leave blank to use one based on your venue name. Letters, numbers and hyphens only.
            </div>
          </>
        )}
        {isSimulator && (
          <>
            <div style={{ borderTop: `1px solid ${BDR}`, marginTop: 8, paddingTop: 12 }}>
              <div style={{ fontSize: '0.7rem', color: MUT, marginBottom: 4 }}>Public Profile URL</div>
            </div>
            <label style={labelStyle}>Custom URL</label>
            <div style={{ display: 'flex', alignItems: 'center', background: BG3, border: `1px solid ${BDR}`, borderRadius: 6, paddingLeft: '0.8rem', overflow: 'hidden' }}>
              <span style={{ fontSize: '0.78rem', color: DIM, whiteSpace: 'nowrap' }}>rippingbombs.com/profile/</span>
              <input
                style={{ flex: 1, minWidth: 0, background: 'transparent', border: 'none', padding: '0.6rem 0.6rem 0.6rem 0', color: TXT, fontSize: '0.85rem', outline: 'none' }}
                value={form.customSlug}
                onChange={(e) => set('customSlug', e.target.value.toLowerCase().replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-'))}
                placeholder={nameToSlug(form.fullName) || 'your-name'}
              />
            </div>
            <div style={{ fontSize: '0.72rem', color: DIM, marginTop: 4 }}>Leave blank to use the URL based on your name. Letters, numbers and hyphens only.</div>
          </>
        )}
        {isSimulator && (
          <>
            <div style={{ borderTop: `1px solid ${BDR}`, marginTop: 8, paddingTop: 12 }}>
              <div style={{ fontSize: '0.7rem', color: MUT, marginBottom: 4 }}>Category Info <span style={{ color: DIM, fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>(so we know which leaderboard to show you)</span></div>
            </div>
            <label style={labelStyle}>Gender</label>
            <select style={inputStyle} value={form.gender} onChange={(e) => set('gender', e.target.value)}>
              <option value="">Select…</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
            <label style={labelStyle}>Date of Birth</label>
            <input type="date" style={inputStyle} value={form.dob} onChange={(e) => set('dob', e.target.value)} />
          </>
        )}
        {(isSimulator || isClub) && (
          <>
            <div style={{ borderTop: `1px solid ${BDR}`, marginTop: 8, paddingTop: 12 }}>
              <div style={{ fontSize: '0.7rem', color: MUT, marginBottom: 4 }}>{isClub ? 'Website & Social Media' : 'Social Media'} <span style={{ color: DIM, fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>(optional — shown on your {isClub ? 'venue page' : 'public profile'})</span></div>
            </div>
            {isClub && (
              <>
                <label style={labelStyle}>🌐 Website</label>
                <input style={inputStyle} value={form.website} onChange={(e) => set('website', e.target.value)} placeholder="yourvenue.com" />
                <label style={labelStyle}>📘 Facebook</label>
                <input style={inputStyle} value={form.facebook} onChange={(e) => set('facebook', e.target.value)} placeholder="@yourpage or facebook.com/yourpage" />
              </>
            )}
            <label style={labelStyle}>📸 Instagram</label>
            <input style={inputStyle} value={form.instagram} onChange={(e) => set('instagram', e.target.value)} placeholder="@yourusername" />
            <label style={labelStyle}>🎵 TikTok</label>
            <input style={inputStyle} value={form.tiktok} onChange={(e) => set('tiktok', e.target.value)} placeholder="@yourusername" />
            <label style={labelStyle}>𝕏 X / Twitter</label>
            <input style={inputStyle} value={form.twitter} onChange={(e) => set('twitter', e.target.value)} placeholder="@yourusername" />
            <label style={labelStyle}>▶ YouTube</label>
            <input style={inputStyle} value={form.youtube} onChange={(e) => set('youtube', e.target.value)} placeholder="@yourchannel" />
          </>
        )}
        {error && <div style={{ fontSize: '0.8rem', color: '#f87171', marginTop: 4 }}>{error}</div>}
        {!isSimulator && (
          <>
            <div style={{ borderTop: `1px solid ${BDR}`, marginTop: 8, paddingTop: 12 }}>
              <div style={{ fontSize: '0.7rem', color: MUT, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span>TV Display Sponsor <span style={{ color: DIM, fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>(optional — shown on your leaderboard TV screen)</span></span>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 4 }}>
              {club?.sponsorLogoUrl ? (
                <img src={club.sponsorLogoUrl} alt="Sponsor logo" style={{ width: 56, height: 56, objectFit: 'contain', background: BG3, border: `1px solid ${BDR}`, borderRadius: 8 }} />
              ) : (
                <div style={{ width: 56, height: 56, background: BG3, border: `1px dashed ${BDR}`, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', color: DIM, fontSize: '0.65rem', textAlign: 'center' }}>No logo</div>
              )}
              <div style={{ flex: 1 }}>
                <div style={labelStyle}>Sponsor Logo</div>
                <SponsorLogoUploader orgId={club?.id} onUploadSuccess={onSponsorLogoUploaded} />
              </div>
            </div>
            <label style={labelStyle}>Sponsor Name</label>
            <input style={inputStyle} value={form.sponsorName} onChange={(e) => set('sponsorName', e.target.value)} placeholder="e.g. Titleist" />
            <label style={labelStyle}>Sponsor Link <span style={{ color: DIM, fontWeight: 400 }}>(optional)</span></label>
            <input style={inputStyle} value={form.sponsorLink} onChange={(e) => set('sponsorLink', e.target.value)} placeholder="https://sponsor-website.com" />
          </>
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
          <button onClick={onClose} style={{ background: 'transparent', border: `1px solid ${BDR}`, color: TXT, padding: '0.45rem 0.9rem', borderRadius: 6, cursor: 'pointer', fontSize: '0.82rem' }}>Cancel</button>
          <button onClick={handleSave} disabled={saving} style={{ background: ORG, color: '#000', fontWeight: 700, padding: '0.5rem 1.1rem', borderRadius: 6, border: 'none', cursor: 'pointer', fontSize: '0.85rem', opacity: saving ? 0.6 : 1 }}>{saving ? 'Saving…' : 'Save Changes'}</button>
        </div>
      </div>
    </div>
  );
}

function DeleteModal({ club, onClose }) {
  const router = useRouter();
  const [input, setInput] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const confirmed = input === 'DELETE';

  const handleDelete = async () => {
    if (!confirmed) return;
    setDeleting(true);
    setError('');
    try {
      // Service-role route — deletes this account's entries and the
      // clubs row itself. The anon client has no delete permission on
      // either table anymore, so this can no longer go direct.
      const res = await fetch('/api/clubs/delete-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: club.id }),
      });
      if (!res.ok) throw new Error('Delete failed');
      localStorage.removeItem('rb_club');
      router.replace('/');
    } catch (err) {
      setError('Something went wrong. Please try again or contact team@rippingbombs.com');
      setDeleting(false);
    }
  };

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 999, padding: '1rem' }}>
      <div onClick={e => e.stopPropagation()} style={{ background: BG2, border: '1px solid rgba(239,68,68,0.4)', borderRadius: 14, padding: '2rem', width: '100%', maxWidth: 420 }}>
        <div style={{ fontSize: '1.3rem', marginBottom: 8 }}>⚠️</div>
        <h2 style={{ margin: '0 0 8px', fontSize: '1.1rem', fontWeight: 700, color: '#f87171' }}>Delete Account</h2>
        <p style={{ margin: '0 0 16px', fontSize: '0.85rem', color: MUT, lineHeight: 1.6 }}>
          This will permanently delete your account and <strong style={{ color: TXT }}>all {club?.accountType === 'simulator' ? 'drives and your public profile page' : 'submitted drives'}</strong>.
          This action cannot be undone.
        </p>
        <div style={{ background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 8, padding: '12px 14px', marginBottom: 16, fontSize: '0.82rem', color: '#fca5a5', lineHeight: 1.6 }}>
          Type <strong>Delete</strong> to confirm
        </div>
        <input
          value={input}
          onChange={e => setInput(e.target.value)}
          placeholder="Type DELETE here"
          autoFocus
          style={{ width: '100%', boxSizing: 'border-box', background: BG3, border: `1px solid ${confirmed ? '#f87171' : BDR}`, borderRadius: 6, padding: '0.6rem 0.8rem', color: TXT, fontSize: '0.9rem', outline: 'none', marginBottom: 12, fontFamily: 'monospace' }}
        />
        {error && <p style={{ margin: '0 0 10px', fontSize: '0.8rem', color: '#f87171' }}>{error}</p>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button onClick={onClose} disabled={deleting} style={{ background: 'transparent', border: `1px solid ${BDR}`, color: TXT, padding: '0.45rem 0.9rem', borderRadius: 6, cursor: 'pointer', fontSize: '0.82rem' }}>Cancel</button>
          <button onClick={handleDelete} disabled={!confirmed || deleting} style={{ background: confirmed ? '#dc2626' : BG3, color: confirmed ? '#fff' : DIM, fontWeight: 700, padding: '0.5rem 1.1rem', borderRadius: 6, border: `1px solid ${confirmed ? '#dc2626' : BDR}`, cursor: confirmed ? 'pointer' : 'not-allowed', fontSize: '0.85rem', opacity: deleting ? 0.6 : 1, transition: 'all .15s' }}>
            {deleting ? 'Deleting…' : 'Delete My Account'}
          </button>
        </div>
      </div>
    </div>
  );
}

// Distance bar — shows your best vs global average
function VsAverageBar({ myBest, globalAvg, label }) {
  if (!myBest || !globalAvg) return null;
  const diff = myBest - globalAvg;
  const ahead = diff >= 0;
  const maxVal = Math.max(myBest, globalAvg) * 1.15;
  const myPct = Math.round((myBest / maxVal) * 100);
  const avgPct = Math.round((globalAvg / maxVal) * 100);
  return (
    <div style={{ background: BG2, border: `1px solid ${BDR}`, borderRadius: 10, padding: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <span style={{ fontSize: '0.75rem', color: MUT }}>vs Global Average · {label}</span>
        <span style={{ fontSize: '0.82rem', fontWeight: 700, color: ahead ? ORG : '#f87171' }}>
          {ahead ? '+' : ''}{diff} yds {ahead ? 'ahead' : 'behind'}
        </span>
      </div>
      <div style={{ marginBottom: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
          <span style={{ fontSize: '0.72rem', color: TXT, fontWeight: 600 }}>Your best</span>
          <span style={{ fontSize: '0.72rem', color: ORG, fontWeight: 700 }}>{myBest} yds</span>
        </div>
        <div style={{ background: BG3, borderRadius: 4, height: 10, overflow: 'hidden' }}>
          <div style={{ width: `${myPct}%`, height: '100%', background: ORG, borderRadius: 4, transition: 'width 0.6s ease' }} />
        </div>
      </div>
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
          <span style={{ fontSize: '0.72rem', color: MUT }}>Global average</span>
          <span style={{ fontSize: '0.72rem', color: MUT }}>{globalAvg} yds</span>
        </div>
        <div style={{ background: BG3, borderRadius: 4, height: 10, overflow: 'hidden' }}>
          <div style={{ width: `${avgPct}%`, height: '100%', background: BDR, borderRadius: 4 }} />
        </div>
      </div>
    </div>
  );
}

// Standalone hero strip for global rank — sits between header and stat cards
// Rank strips: side-by-side columns on desktop; on phones each rank becomes a
// compact row (label + context on the left, big number on the right) so nothing
// is squeezed into narrow columns or indented behind a divider.
const RANK_CSS = `
@media (max-width: 640px) {
  .rb-rank-strip { flex-direction: column !important; flex-wrap: nowrap !important; padding: 4px 16px !important; row-gap: 0 !important; }
  .rb-rank-col { flex: none !important; width: 100%; min-width: 0 !important; padding: 16px 0 !important; border-left: none !important; border-top: 1px solid rgba(255,255,255,0.08) !important; display: grid !important; grid-template-columns: minmax(0,1fr) auto; grid-template-areas: "label num" "meta num" "extra extra"; column-gap: 12px; row-gap: 6px; align-items: center; }
  .rb-rank-col:first-child { border-top: none !important; }
  .rb-rank-label { grid-area: label; }
  .rb-rank-num { grid-area: num; justify-self: end; font-size: 1.9rem !important; }
  .rb-rank-meta { grid-area: meta; }
  .rb-rank-extra { grid-area: extra; flex-direction: row !important; flex-wrap: wrap; align-items: center; gap: 8px 12px !important; }
  .rb-rank-muted { grid-column: 1 / -1; font-size: 0.85rem !important; }
}
`;
function RankStyles() { return <style>{RANK_CSS}</style>; }

function RankColumn({ label, rank, total, percentile, chip, sub, muted, first }) {
  return (
    <div className="rb-rank-col" style={{
      flex: '1 1 200px',
      minWidth: 170,
      display: 'flex',
      flexDirection: 'column',
      gap: 8,
      paddingLeft: first ? 0 : '1.5rem',
      borderLeft: first ? 'none' : '1px solid rgba(255,255,255,0.1)',
    }}>
      <span className="rb-rank-label" style={{ fontSize: '0.78rem', color: MUT, fontWeight: 600 }}>
        {label}
      </span>
      {rank ? (
        <>
          <span className="rb-rank-num" style={{ fontSize: '2rem', fontWeight: 900, color: ORG, letterSpacing: '-0.03em', lineHeight: 1 }}>
            #{rank}
          </span>
          <div className="rb-rank-meta" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {percentile != null && (
              <span style={{ background: 'rgba(255,0,144,0.16)', color: ORG, border: '1px solid rgba(255,255,255,0.14)', borderRadius: 20, padding: '3px 10px', fontSize: '0.75rem', fontWeight: 700 }}>
                Top {percentile}%
              </span>
            )}
            {total != null && (
              <span style={{ fontSize: '0.78rem', color: MUT }}>
                of {total.toLocaleString()}
              </span>
            )}
          </div>
          {(chip || sub) && (
            <div className="rb-rank-extra" style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
              {chip}
              {sub && (
                <span style={{ fontSize: '0.78rem', color: MUT, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={sub}>
                  {sub}
                </span>
              )}
            </div>
          )}
        </>
      ) : (
        <span className="rb-rank-muted" style={{ fontSize: '0.82rem', color: DIM, fontStyle: 'italic', lineHeight: 1.4 }}>
          {muted || 'Not ranked yet'}
        </span>
      )}
    </div>
  );
}

function RankStrip({ rank, totalClubs, percentile, category, countryRank, countryTotal, countryPercentile, countryCode, myVenueRank, myVenueTotal, myVenuePercentile, myVenueName }) {
  if (!rank) return null;
  return (
    <>
    <RankStyles />
    <div className="rb-rank-strip" style={{background:'#242424',border:'1px solid rgba(255,255,255,0.14)',borderRadius:12,padding:'1.25rem 1.5rem',display:'flex',flexWrap:'wrap',rowGap:'1.25rem'}}>
      <RankColumn
        first
        label="Global rank"
        rank={rank}
        total={totalClubs}
        percentile={percentile}
        chip={category && (
          <span style={{ alignSelf: 'flex-start', background: 'rgba(255,255,255,0.08)', color: MUT, border: `1px solid ${BDR}`, borderRadius: 20, padding: '3px 11px', fontSize: '0.7rem', fontWeight: 600, letterSpacing: '0.03em' }}>
            {getCategoryLabel(category)}
          </span>
        )}
      />
      <RankColumn
        label="Country rank"
        rank={countryRank}
        total={countryTotal}
        percentile={countryPercentile}
        chip={countryCode && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }}>
            {cloneElement(countryFlag(countryCode), { style: { width: 18, height: 13, objectFit: 'cover', borderRadius: 2 } })}
            <span style={{ fontSize: '0.72rem', color: MUT }}>{countryCode}</span>
          </span>
        )}
        muted="Add a country to your profile to see this"
      />
      <RankColumn
        label="Venue rank"
        rank={myVenueRank}
        total={myVenueTotal}
        percentile={myVenuePercentile}
        sub={myVenueName}
        muted="Submit a drive with a venue selected to see this"
      />
    </div>
    </>
  );
}

// Peer-group rank strip — Age Group and Handicap Group ranks. Kept separate
// from RankStrip (Global/Country/Venue) since these two are specifically
// about "players like you", not "everywhere you've played" — and because a
// club/venue account represents many different players, so this strip only
// ever renders for individual/simulator accounts.
function PeerGroupRankStrip({ show, ageGroupRank, ageGroupTotal, ageGroupLabel, hcpGroupRank, hcpGroupTotal, hcpGroupLabel }) {
  if (!show) return null;
  return (
    <>
    <RankStyles />
    <div className="rb-rank-strip" style={{
      background: BG2,
      border: `1px solid ${BDR}`,
      borderRadius: 12,
      padding: '1.25rem 1.5rem',
      display: 'flex',
      flexWrap: 'wrap',
      rowGap: '1.25rem',
    }}>
      <RankColumn
        first
        label="Age group rank"
        rank={ageGroupRank}
        total={ageGroupTotal}
        percentile={ageGroupRank && ageGroupTotal ? Math.round((ageGroupRank / ageGroupTotal) * 100) : null}
        chip={ageGroupLabel && (
          <span style={{ alignSelf: 'flex-start', background: 'rgba(255,255,255,0.08)', color: MUT, border: `1px solid ${BDR}`, borderRadius: 20, padding: '3px 11px', fontSize: '0.7rem', fontWeight: 600, letterSpacing: '0.03em' }}>
            Age {ageGroupLabel}
          </span>
        )}
        muted="Add your age to your profile to see this"
      />
      <RankColumn
        label="Handicap group rank"
        rank={hcpGroupRank}
        total={hcpGroupTotal}
        percentile={hcpGroupRank && hcpGroupTotal ? Math.round((hcpGroupRank / hcpGroupTotal) * 100) : null}
        chip={hcpGroupLabel && (
          <span style={{ alignSelf: 'flex-start', background: 'rgba(255,255,255,0.08)', color: MUT, border: `1px solid ${BDR}`, borderRadius: 20, padding: '3px 11px', fontSize: '0.7rem', fontWeight: 600, letterSpacing: '0.03em' }}>
            {hcpGroupLabel} Handicap
          </span>
        )}
        muted="Submit a drive with your handicap set to see this"
      />
    </div>
    </>
  );
}

// Standalone hero strip for venue composite rank (club/venue accounts) — averages
// each category's percentile rank so a venue isn't judged on one lucky drive or
// penalized for categories it hasn't got data in yet.
function VenueRankStrip({ rank, totalVenues, scorePercentile, categoriesCounted }) {
  if (!rank) return null;
  return (
    <div style={{background:'#242424',border:'1px solid rgba(255,255,255,0.14)',borderRadius:12,padding:'1.25rem 1.5rem',display:'flex',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:'0.75rem'}}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.75rem', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '2.6rem', fontWeight: 900, color: ORG, letterSpacing: '-0.03em', lineHeight: 1 }}>
          #{rank}
        </span>
        <span style={{ fontSize: '0.95rem', fontWeight: 600, color: TXT }}>
          Global Venue Rank
        </span>
        {categoriesCounted > 0 && (
          <span title="Averaged across each category's percentile rank among venues, so no single lucky drive or missing category skews it" style={{ background: 'rgba(255,255,255,0.08)', color: MUT, border: `1px solid ${BDR}`, borderRadius: 20, padding: '3px 11px', fontSize: '0.72rem', fontWeight: 600, letterSpacing: '0.03em', cursor: 'help' }}>
            {categoriesCounted} {categoriesCounted === 1 ? 'category' : 'categories'} counted
          </span>
        )}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
        {scorePercentile != null && (
          <span style={{ background: 'rgba(255,0,144,0.16)', color: ORG, border: '1px solid rgba(255,255,255,0.14)', borderRadius: 20, padding: '4px 12px', fontSize: '0.78rem', fontWeight: 700, letterSpacing: '0.03em' }}>
            Top {scorePercentile}% avg. across categories
          </span>
        )}
        {totalVenues && (
          <span style={{ fontSize: '0.78rem', color: MUT }}>
            of {totalVenues.toLocaleString()} venues worldwide
          </span>
        )}
      </div>
    </div>
  );
}

// A–Z strip for jumping to players by first letter of name.
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

function AlphabetFilter({ active, availableLetters, onSelect }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, padding: '0.75rem 1.25rem', borderBottom: `1px solid ${BDR}`, background: BG3, borderRadius: 10 }}>
      <button
        onClick={() => onSelect(null)}
        style={{
          background: active === null ? ORG : 'transparent',
          color: active === null ? '#000' : MUT,
          border: `1px solid ${active === null ? ORG : BDR}`,
          borderRadius: 6,
          padding: '2px 8px',
          fontSize: '0.72rem',
          fontWeight: 700,
          cursor: 'pointer',
        }}>
        All
      </button>
      {ALPHABET.map((letter) => {
        const has = availableLetters.has(letter);
        const isActive = active === letter;
        return (
          <button
            key={letter}
            onClick={() => has && onSelect(letter)}
            disabled={!has}
            style={{
              background: isActive ? ORG : 'transparent',
              color: isActive ? '#000' : has ? TXT : DIM,
              border: `1px solid ${isActive ? ORG : BDR}`,
              borderRadius: 6,
              width: 26,
              height: 26,
              fontSize: '0.72rem',
              fontWeight: 700,
              cursor: has ? 'pointer' : 'not-allowed',
              opacity: has ? 1 : 0.4,
            }}>
            {letter}
          </button>
        );
      })}
    </div>
  );
}

// Per-player breakdown table (for club accounts)
function PlayerBreakdown({ entries }) {
  const [activeLetter, setActiveLetter] = useState(null);

  const players = {};
  entries.forEach((e) => {
    if (!players[e.player]) players[e.player] = [];
    players[e.player].push(Number(e.dist));
  });
  const rows = Object.entries(players)
    .map(([name, dists]) => ({ name, best: Math.max(...dists), avg: avg(dists), count: dists.length }))
    .sort((a, b) => b.best - a.best);

  if (rows.length === 0) return null;
  const topBest = rows[0].best;

  const availableLetters = new Set(
    rows.map((r) => (r.name || '').trim().charAt(0).toUpperCase()).filter((l) => ALPHABET.includes(l))
  );
  const visibleRows = activeLetter
    ? rows.filter((r) => (r.name || '').trim().charAt(0).toUpperCase() === activeLetter)
    : rows;

  return (
    <div style={{ background: BG2, border: `1px solid ${BDR}`, borderRadius: 10, overflow: 'hidden' }}>
      <div style={{ padding: '1rem 1.25rem', borderBottom: `1px solid ${BDR}` }}>
        <h2 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 600 }}>Player Breakdown</h2>
      </div>
      {rows.length > 10 && (
        <AlphabetFilter active={activeLetter} availableLetters={availableLetters} onSelect={setActiveLetter} />
      )}
      {visibleRows.length === 0 ? (
        <div style={{ padding: '2rem', textAlign: 'center', color: MUT, fontSize: '0.85rem' }}>
          No players starting with "{activeLetter}".
        </div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 480 }}>
            <thead>
              <tr style={{ background: BG3, borderBottom: `1px solid ${BDR}` }}>
                {['Player', 'Best Drive', 'Avg Drive', 'Submissions', ''].map((h) => (
                  <th key={h} style={{ padding: '0.6rem 1.1rem', textAlign: 'left', fontSize: '0.68rem', color: MUT, fontWeight: 600 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((r) => {
                const barPct = Math.round((r.best / topBest) * 100);
                const isTop = r.best === topBest;
                return (
                  <tr key={r.name} style={{ borderBottom: `1px solid ${BDR}` }}>
                    <td style={{ padding: '0.85rem 1.1rem', fontWeight: 600, fontSize: '0.88rem', color: TXT }}>{r.name}</td>
                    <td style={{ padding: '0.85rem 1.1rem', fontWeight: 700, color: isTop ? ORG : TXT, fontSize: '0.9rem' }}>{r.best} yds</td>
                    <td style={{ padding: '0.85rem 1.1rem', color: MUT, fontSize: '0.85rem' }}>{r.avg} yds</td>
                    <td style={{ padding: '0.85rem 1.1rem', color: MUT, fontSize: '0.85rem' }}>{r.count}</td>
                    <td style={{ padding: '0.85rem 1.1rem', minWidth: 120 }}>
                      <div style={{ background: BG3, borderRadius: 3, height: 6, overflow: 'hidden' }}>
                        <div style={{ width: `${barPct}%`, height: '100%', background: isTop ? ORG : BDR, borderRadius: 3 }} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// Recent drives table
const DRIVES_PAGE_SIZE = 20;

function DriveHistory({ entries, lastDriveDate, isClub }) {
  const [page, setPage] = useState(0);
  const daysSince = lastDriveDate ? Math.floor((Date.now() - new Date(lastDriveDate)) / 86400000) : null;
  const nudge = daysSince === null
    ? (isClub ? "No drives submitted yet — log your first player's drive!" : "You haven't submitted a drive yet — get on the board!")
    : daysSince > 14
    ? (isClub ? `It's been ${daysSince} days since your last submission. Time to log another one?` : `It's been ${daysSince} days since your last submission. Time to rip another one?`)
    : null;

  // Category labels: Bomb Squad is based on each player's longest drive in this list.
  const bestMap = bestDistByPlayer(entries);

  // Long lists paginate since they can otherwise get massive.
  const usePagination = entries.length > DRIVES_PAGE_SIZE;
  const pageCount = usePagination ? Math.ceil(entries.length / DRIVES_PAGE_SIZE) : 1;
  const currentPage = Math.min(page, pageCount - 1);

  useEffect(() => {
    setPage(0);
  }, [entries.length]);

  const visibleEntries = usePagination
    ? entries.slice(currentPage * DRIVES_PAGE_SIZE, currentPage * DRIVES_PAGE_SIZE + DRIVES_PAGE_SIZE)
    : entries;
  return (
    <div style={{ background: BG2, border: `1px solid ${BDR}`, borderRadius: 10, overflow: 'hidden' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem 1.25rem', borderBottom: `1px solid ${BDR}`, flexWrap: 'wrap', gap: '0.5rem' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 600 }}>All Submitted Drives</h2>
          {nudge && <p style={{ margin: '3px 0 0', fontSize: '0.78rem', color: MUT }}>{nudge}</p>}
        </div>
        {entries.length > 0 && (
          <a href="/submit" style={{ background: ORG, color: '#000', fontWeight: 700, fontSize: '0.78rem', padding: '0.38rem 0.85rem', borderRadius: 6, textDecoration: 'none' }}>+ Submit {isClub ? 'a' : 'Your'} Drive</a>
        )}
      </div>

      {entries.length === 0 ? (
        <div style={{ padding: '3rem', textAlign: 'center', color: MUT }}>
          <p style={{ marginBottom: '1rem' }}>No drives submitted yet.</p>
          <a href="/submit" style={{ background: ORG, color: '#000', fontWeight: 700, padding: '0.55rem 1.25rem', borderRadius: 7, textDecoration: 'none', fontSize: '0.9rem' }}>{isClub ? 'Submit a drive' : 'Submit your first drive'}</a>
        </div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 560 }}>
            <thead>
              <tr style={{ background: BG3, borderBottom: `1px solid ${BDR}` }}>
                {['#', 'Distance', 'Player', 'Club Used', 'HCP', 'Date', 'Category'].map((h) => (
                  <th key={h} style={{ padding: '0.55rem 1rem', textAlign: 'left', fontSize: '0.68rem', color: MUT, fontWeight: 600 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleEntries.map((e, i) => {
                const rowNumber = (usePagination ? currentPage * DRIVES_PAGE_SIZE : 0) + i + 1;
                return (
                <tr key={e.id} style={{ borderBottom: i < visibleEntries.length - 1 ? `1px solid ${BDR}` : 'none' }}
                  onMouseEnter={(el) => el.currentTarget.style.background = 'rgba(255,0,144,0.08)'}
                  onMouseLeave={(el) => el.currentTarget.style.background = 'transparent'}>
                  <td style={{ padding: '0.8rem 1rem', color: DIM, fontSize: '0.78rem' }}>#{rowNumber}</td>
                  <td style={{ padding: '0.8rem 1rem', fontWeight: 700, color: rowNumber === 1 ? ORG : TXT, fontSize: '0.9rem' }}>{Number(e.dist)} yds</td>
                  <td style={{ padding: '0.8rem 1rem', color: MUT, fontSize: '0.85rem' }}>{e.player}</td>
                  <td style={{ padding: '0.8rem 1rem', color: MUT, fontSize: '0.82rem' }}>{e.club || '—'}</td>
                  <td style={{ padding: '0.8rem 1rem', color: MUT, fontSize: '0.82rem' }}>{e.hcp ?? '—'}</td>
                  <td style={{ padding: '0.8rem 1rem', color: MUT, fontSize: '0.8rem' }}>{fmtDate(e.date)}</td>
                  <td style={{ padding: '0.8rem 1rem' }}>
                    <span style={{ background: BG3, border: `1px solid ${BDR}`, borderRadius: 20, padding: '2px 8px', fontSize: '0.68rem', color: MUT, whiteSpace: 'nowrap' }}>
                      {getCategoryLabel(getCategory(e, bestMap))}
                    </span>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
          {usePagination && (
            <div style={{ padding: '0.85rem 1.25rem', borderTop: `1px solid ${BDR}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <span style={{ fontSize: '0.78rem', color: MUT }}>
                Showing {currentPage * DRIVES_PAGE_SIZE + 1}–{Math.min((currentPage + 1) * DRIVES_PAGE_SIZE, entries.length)} of {entries.length}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={currentPage === 0}
                  style={{ background: 'transparent', border: `1px solid ${BDR}`, color: currentPage === 0 ? DIM : TXT, padding: '0.35rem 0.8rem', borderRadius: 6, fontSize: '0.78rem', cursor: currentPage === 0 ? 'not-allowed' : 'pointer' }}>
                  ← Prev
                </button>
                <span style={{ fontSize: '0.78rem', color: MUT }}>Page {currentPage + 1} of {pageCount}</span>
                <button
                  onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
                  disabled={currentPage >= pageCount - 1}
                  style={{ background: 'transparent', border: `1px solid ${BDR}`, color: currentPage >= pageCount - 1 ? DIM : TXT, padding: '0.35rem 0.8rem', borderRadius: 6, fontSize: '0.78rem', cursor: currentPage >= pageCount - 1 ? 'not-allowed' : 'pointer' }}>
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Weekly leaderboard — split by category, resets every Monday
const WEEKLY_MEDALS = ['', '', ''];
// Individual/simulator accounts' own single-category weekly view. Reuses
// WeeklyCategoryCard — the exact same card component the club/venue scroll
// row renders — so a player sees their category in the identical visual
// style as the homepage, just as a single static card instead of a scroll
// row of six, since only one category is relevant to them.
// Shown instead of a guessed/generic leaderboard when a player has no
// submitted drives yet AND no profile gender/dob set — i.e. we genuinely
// have no basis for a category. Most common right after a Google sign-up,
// which doesn't collect either.
function CompleteProfilePrompt({ onEditClick }) {
  return (
    <div style={{ background: BG2, border: '1px solid rgba(255,255,255,0.14)', borderRadius: 10, padding: '1rem 1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
      <div style={{ fontSize: '0.85rem', color: TXT }}>
        Complete your profile so we know which leaderboard to show you.
      </div>
      <button onClick={onEditClick} style={{ background: ORG, color: '#000', fontWeight: 700, fontSize: '0.8rem', padding: '0.45rem 1rem', borderRadius: 6, border: 'none', cursor: 'pointer', whiteSpace: 'nowrap' }}>
        Edit Profile
      </button>
    </div>
  );
}

function WeeklyLeaderboard({ weeklyData }) {
  const { weekStart, weekEnd, hasSubmitted, category, myBest, rank, total, top5, clubId } = weeklyData;
  const rangeLabel = fmtWeekRange(weekStart, weekEnd);
  const daysLeft = daysUntilWeekReset(weekEnd);
  const hasEntries = top5.length > 0;
  const leaderDist = hasEntries ? Number(top5[0].dist) : null;

  const cat = {
    key: category || 'overall',
    label: category ? getCategoryLabel(category) : "This Week's Leaders",
    top3: top5,
  };

  return (
    <div style={{ background: BG2, border: `1px solid ${BDR}`, borderRadius: 10, overflow: 'hidden' }}>
      <div style={{ padding: '1rem 1.25rem', borderBottom: `1px solid ${BDR}` }}>
        <h2 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 600 }}>This Week's Leaderboard</h2>
        <p style={{ margin: '3px 0 0', fontSize: '0.78rem', color: MUT }}>
          {category ? getCategoryLabel(category) : 'All categories'} · {rangeLabel} · resets in {daysLeft} day{daysLeft === 1 ? '' : 's'}
        </p>
      </div>

      {hasSubmitted && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.85rem', padding: '1.1rem 1.25rem 0' }}>
          <StatCard label={`Weekly Rank · ${getCategoryLabel(category)}`} value={rank ? `#${rank}` : '—'} accent sub={total ? `of ${total} this week` : null} />
          <StatCard label="This Week's Best" value={fmt(myBest)} />
        </div>
      )}

      {!hasSubmitted && hasEntries && (
        <div style={{ margin: '1.1rem 1.25rem 0', padding: '0.9rem 1.1rem', borderRadius: 8, background: 'rgba(255,255,255,0.03)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ fontSize: '0.82rem', color: TXT }}>
            This week's leader is out at <strong style={{ color: ORG }}>{fmt(leaderDist)}</strong> — think you can beat it?
          </div>
          <a href="/submit" style={{ background: ORG, color: '#000', fontWeight: 700, fontSize: '0.78rem', padding: '0.4rem 0.9rem', borderRadius: 6, textDecoration: 'none', whiteSpace: 'nowrap' }}>Submit your drive</a>
        </div>
      )}

      <div style={{ padding: '1.1rem 1.25rem' }}>
        {hasEntries ? (
          <WeeklyCategoryCard cat={cat} meId={clubId} />
        ) : (
          <div style={{ textAlign: 'center', color: MUT, padding: '1rem 0' }}>
            <p style={{ marginBottom: '1rem', fontSize: '0.88rem' }}>No drives submitted this week yet — every category resets Monday, so this is your chance to lead it.</p>
            <a href="/submit" style={{ background: ORG, color: '#000', fontWeight: 700, padding: '0.55rem 1.25rem', borderRadius: 7, textDecoration: 'none', fontSize: '0.9rem' }}>Submit this week's drive</a>
          </div>
        )}
      </div>
    </div>
  );
}

// Horizontal-scrolling, all-category weekly leaderboard — used for club/venue
// accounts, mirroring the homepage's "This Week" widget (index.jsx) so a
// venue sees the same live competition view visitors see, not just their
// own single category. Individual/simulator accounts keep WeeklyLeaderboard
// above, since they only care about their own category.

// Ported from index.jsx — same drag/loop-scroll behavior, just without the
// full-bleed edge margins (dashboard cards are boxed, not edge-to-edge).
function InfiniteScrollRow({ items, renderItem, cardWidth = 190, gap = 10 }) {
  const scrollRef = useRef(null);
  const [showHint, setShowHint] = useState(true);
  const loopItems = [...items, ...items, ...items];
  const drag = useRef({ isDown: false, startX: 0, startScrollLeft: 0, moved: false });

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const setWidth = el.scrollWidth / 3;
    el.scrollLeft = setWidth;
  }, [items]);

  function handleScroll() {
    const el = scrollRef.current;
    if (!el) return;
    const setWidth = el.scrollWidth / 3;
    if (el.scrollLeft < setWidth * 0.5) {
      el.scrollLeft += setWidth;
    } else if (el.scrollLeft > setWidth * 1.5) {
      el.scrollLeft -= setWidth;
    }
  }

  function dismissHint() { setShowHint(false); }

  function handlePointerDown(e) {
    if (e.pointerType !== 'mouse') { dismissHint(); return; }
    const el = scrollRef.current;
    drag.current = { isDown: true, startX: e.clientX, startScrollLeft: el.scrollLeft, moved: false, pointerId: e.pointerId };
    el.style.cursor = 'grabbing';
  }

  function handlePointerMove(e) {
    if (e.pointerType !== 'mouse' || !drag.current.isDown) return;
    const el = scrollRef.current;
    const dx = e.clientX - drag.current.startX;
    if (Math.abs(dx) > 3 && !drag.current.moved) {
      drag.current.moved = true;
      el.setPointerCapture?.(e.pointerId);
    }
    if (drag.current.moved) el.scrollLeft = drag.current.startScrollLeft - dx;
    dismissHint();
  }

  function endDrag(e) {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    drag.current.isDown = false;
    const el = scrollRef.current;
    if (el) {
      el.style.cursor = 'grab';
      if (e.pointerId != null && el.hasPointerCapture?.(e.pointerId)) el.releasePointerCapture(e.pointerId);
    }
  }

  function handleClickCapture(e) {
    if (drag.current.moved) {
      e.preventDefault();
      e.stopPropagation();
      drag.current.moved = false;
    }
  }

  return (
    <div style={{ position: 'relative' }}>
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerLeave={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={handleClickCapture}
        onTouchStart={dismissHint}
        className="rb-dash-scroll-row"
        style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', cursor: 'grab', touchAction: 'pan-x' }}
      >
        <div style={{ display: 'flex', alignItems: 'stretch', gap }}>
          {loopItems.map((item, i) => (
            <div key={`${item.key}-${i}`} style={{ flex: `0 0 ${cardWidth}px`, minWidth: 0, display: 'flex' }}>
              {renderItem(item)}
            </div>
          ))}
          {showHint && (
            <div aria-hidden style={{ position: 'sticky', right: 0, alignSelf: 'stretch', width: 0, flexShrink: 0, zIndex: 2, pointerEvents: 'none' }}>
              <div style={{ position: 'absolute', top: '50%', right: 14, transform: 'translateY(-50%)', width: 40, height: 40, borderRadius: '50%', background: 'rgba(20,20,20,0.55)', border: '1px solid rgba(255,255,255,0.25)', backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 14px rgba(0,0,0,0.45)', animation: 'rbDashArrowPulse 1.6s ease-in-out infinite' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.95)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 6 15 12 9 18" /></svg>
              </div>
            </div>
          )}
        </div>
      </div>
      <style jsx>{`
        .rb-dash-scroll-row::-webkit-scrollbar { display: none; }
        .rb-dash-scroll-row { scrollbar-width: none; -ms-overflow-style: none; }
        @keyframes rbDashArrowPulse {
          0%, 100% { opacity: 0.55; transform: translate(0,-50%); }
          50% { opacity: 1; transform: translate(4px,-50%); }
        }
      `}</style>
    </div>
  );
}

function WeeklyCategoryCard({ cat, meId }) {
  const { top3, label } = cat;
  return (
    <div style={{ background: BG3, border: `1px solid ${top3.length ? 'rgba(255,0,144,0.2)' : BDR}`, borderRadius: 10, padding: '0.9rem 1rem', display: 'flex', flexDirection: 'column', minHeight: 200, width: '100%', boxSizing: 'border-box' }}>
      <span style={{ fontSize: '0.68rem', color: ORG, fontWeight: 600, marginBottom: 10 }}>{label}</span>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: top3.length === 0 ? 'center' : 'flex-start' }}>
        {top3.length === 0 ? (
          <div style={{ fontSize: '0.78rem', color: DIM, lineHeight: 1.6 }}>No entry yet —<br />be the first!</div>
        ) : (
          top3.map((e, i) => {
            const isMe = meId != null && e.orgId === meId;
            return (
              <div key={e.id || `${e.orgId}-${i}`} style={{ display: 'flex', flexDirection: 'column', gap: 3, padding: '0.5rem 0', borderBottom: i < top3.length - 1 ? `1px solid ${BDR}` : 'none', background: isMe ? 'rgba(255,0,144,0.08)' : 'transparent', marginLeft: isMe ? -8 : 0, marginRight: isMe ? -8 : 0, paddingLeft: isMe ? 8 : 0, paddingRight: isMe ? 8 : 0, borderRadius: isMe ? 6 : 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0, flex: 1, overflow: 'hidden' }}>
                    <span style={{ fontSize: '0.8rem', flexShrink: 0 }}>{WEEKLY_MEDALS[i] || `#${i + 1}`}</span>
                    <span style={{ fontWeight: 700, fontSize: '0.8rem', color: isMe ? ORG : TXT, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.player}{isMe ? ' (you)' : ''}</span>
                  </div>
                  <div style={{ flexShrink: 0 }}>
                    <span style={{ fontFamily: SANS, fontSize: '1.3rem', color: i === 0 ? ORG : MUT, fontWeight: 700, letterSpacing: -0.2 }}>{Number(e.dist)}</span>
                    <span style={{ fontSize: '0.6rem', color: DIM, marginLeft: 2 }}>yds</span>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, paddingLeft: 19 }}>
                  {e.org?.avatarUrl && (
                    <img src={e.org.avatarUrl} onError={(ev) => { ev.target.style.display = 'none'; }} style={{ width: 16, height: 16, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
                  )}
                  {e.org?.country && <span title={e.org.country} style={{ flexShrink: 0, lineHeight: 0 }}>{cloneElement(countryFlag(e.org.country), { style: { width: 16, height: 11, objectFit: 'cover', borderRadius: 2, display: 'block' } })}</span>}
                  <span style={{ fontSize: '0.66rem', color: DIM, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {e.org?.courseName || e.org?.fullName || '—'}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function WeeklyCategoryScroll({ categories, weekStart, weekEnd }) {
  const rangeLabel = fmtWeekRange(weekStart, weekEnd);
  const daysLeft = daysUntilWeekReset(weekEnd);
  return (
    <div style={{ background: BG2, border: `1px solid ${BDR}`, borderRadius: 10, overflow: 'hidden' }}>
      <div style={{ padding: '1rem 1.25rem', borderBottom: `1px solid ${BDR}` }}>
        <h2 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 600 }}>This Week's Leaderboard</h2>
        <p style={{ margin: '3px 0 0', fontSize: '0.78rem', color: MUT }}>
          {rangeLabel} · resets in {daysLeft} day{daysLeft === 1 ? '' : 's'} · every category, platform-wide
        </p>
      </div>
      <div style={{ padding: '1.1rem 1.25rem' }}>
        <InfiniteScrollRow items={categories} renderItem={(cat) => <WeeklyCategoryCard cat={cat} />} />
      </div>
    </div>
  );
}

function TvDisplayPromo({ club, onManageClick }) {
  const [copied, setCopied] = useState(false);
  const hasSponsor = !!(club?.sponsorName || club?.sponsorLogoUrl);
  const displayUrl = club?.customSlug ? `rippingbombs.com/venue-display/${club.customSlug}` : null;

  const handleCopy = async (text) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        // Fallback for non-HTTPS/older browsers where navigator.clipboard is unavailable
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch (err) {
      console.error('Copy failed:', err);
    }
  };

  return (
    <div style={{ background: `linear-gradient(135deg, ${BG2}, ${BG3})`, border: '1px solid rgba(255,255,255,0.14)', borderRadius: 10, padding: '1.25rem 1.5rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flex: '1 1 320px' }}>
        <div style={{ fontSize: '1.6rem', lineHeight: 1 }}>📺</div>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 3 }}>
            <span style={{ fontSize: '0.95rem', fontWeight: 800 }}>TV Display &amp; Sponsors</span>
          </div>
          {displayUrl ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
              <code style={{ fontSize: '0.8rem', color: TXT, background: 'rgba(255,255,255,0.06)', padding: '3px 8px', borderRadius: 5 }}>{displayUrl}</code>
              <button
                onClick={() => handleCopy(`https://${displayUrl}`)}
                style={{ background: copied ? 'rgba(255,0,144,0.15)' : 'transparent', border: `1px solid ${copied ? ORG : BDR}`, color: copied ? ORG : MUT, padding: '2px 8px', borderRadius: 5, fontSize: '0.7rem', cursor: 'pointer', minWidth: 46, transition: 'all 0.15s ease' }}
              >
                {copied ? 'Copied!' : 'Copy'}
              </button>
            </div>
          ) : (
            <p style={{ margin: 0, fontSize: '0.82rem', color: MUT, lineHeight: 1.5, maxWidth: 480 }}>
              Show a live, always-on leaderboard on any TV at your venue. Set a custom URL below to get your link.
            </p>
          )}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <a href="/venue-setup" style={{ background: 'transparent', border: `1px solid ${BDR}`, color: TXT, padding: '0.55rem 1rem', borderRadius: 7, fontSize: '0.82rem', textDecoration: 'none', whiteSpace: 'nowrap' }}>
          Setup Guide
        </a>
        <a href="/for-venues" target="_blank" rel="noreferrer" style={{ background: 'transparent', border: `1px solid ${BDR}`, color: TXT, padding: '0.55rem 1rem', borderRadius: 7, fontSize: '0.82rem', textDecoration: 'none', whiteSpace: 'nowrap' }}>
          See it in action
        </a>
        <button onClick={onManageClick} style={{ background: ORG, color: '#000', fontWeight: 700, border: 'none', padding: '0.55rem 1.1rem', borderRadius: 7, cursor: 'pointer', fontSize: '0.82rem', whiteSpace: 'nowrap' }}>
          {hasSponsor ? 'Manage Sponsor' : 'Set Up Sponsor'}
        </button>
      </div>
    </div>
  );
}

function VenueBadgeCard({ club }) {
  const [copied, setCopied] = useState(false);

  const slug = club?.customSlug || nameToSlug(club?.courseName);
  if (!slug) return null;

  const badgeImgUrl = `https://www.rippingbombs.com/api/badge/${slug}`;
  const clubPageUrl = `https://www.rippingbombs.com/clubs/${slug}`;
  const embedCode = `<a href="${clubPageUrl}" target="_blank" rel="noopener">\n  <img src="${badgeImgUrl}" alt="${(club?.courseName || 'Our venue')} Long Drive Leaderboard — Ripping Bombs" width="300" height="130" />\n</a>`;

  const handleCopy = async () => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(embedCode);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = embedCode;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch (err) {
      console.error('Copy failed:', err);
    }
  };

  return (
    <div style={{ background: `linear-gradient(135deg, ${BG2}, ${BG3})`, border: '1px solid rgba(255,255,255,0.14)', borderRadius: 10, padding: '1.25rem 1.5rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 18 }}>
      <div style={{ flex: '0 0 auto' }}>
        <img
          src={badgeImgUrl}
          alt={`${club?.courseName || 'Your venue'} leaderboard badge preview`}
          width={300}
          height={130}
          style={{ display: 'block', borderRadius: 8, border: `1px solid ${BDR}` }}
        />
      </div>
      <div style={{ flex: '1 1 280px', minWidth: 240 }}>
        <div style={{ fontSize: '0.95rem', fontWeight: 800, marginBottom: 4 }}>
          Embed Your Leaderboard Badge
        </div>
        <p style={{ margin: '0 0 12px', fontSize: '0.82rem', color: MUT, lineHeight: 1.5, maxWidth: 480 }}>
          Add this to your website — it shows your venue's current top drive and links back to your live leaderboard page. Updates automatically, no maintenance needed.
        </p>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' }}>
          <pre style={{ margin: 0, fontSize: '0.72rem', color: TXT, background: 'rgba(255,255,255,0.06)', padding: '8px 10px', borderRadius: 5, whiteSpace: 'pre-wrap', wordBreak: 'break-all', maxWidth: 420, fontFamily: 'monospace' }}>
            {embedCode}
          </pre>
          <button
            onClick={handleCopy}
            style={{ background: copied ? 'rgba(255,0,144,0.15)' : 'transparent', border: `1px solid ${copied ? ORG : BDR}`, color: copied ? ORG : MUT, padding: '4px 10px', borderRadius: 5, fontSize: '0.72rem', cursor: 'pointer', minWidth: 56, transition: 'all 0.15s ease', whiteSpace: 'nowrap' }}
          >
            {copied ? 'Copied!' : 'Copy Code'}
          </button>
        </div>
      </div>
    </div>
  );
}

function ShareProfileCard({ club, rank, percentile }) {
  const [copied, setCopied] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);

  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.share) setCanNativeShare(true);
  }, []);

  const slug = club?.customSlug || nameToSlug(club?.fullName);
  if (!slug) return null;

  const profileUrl = `rippingbombs.com/profile/${slug}`;
  const fullUrl = `https://${profileUrl}`;
  const shareText = rank && percentile != null
    ? `I'm ranked #${rank} (top ${percentile}%) for longest drive on Ripping Bombs`
    : `Check out my longest drive stats on Ripping Bombs`;

  const handleCopy = async () => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(fullUrl);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = fullUrl;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch (err) {
      console.error('Copy failed:', err);
    }
  };

  const handleNativeShare = async () => {
    try {
      await navigator.share({ title: 'Ripping Bombs', text: shareText, url: fullUrl });
    } catch (err) {
      // user cancelled or share failed — no-op
    }
  };

  const xShareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(fullUrl)}`;
  const waShareUrl = `https://wa.me/?text=${encodeURIComponent(`${shareText} ${fullUrl}`)}`;
  const fbShareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(fullUrl)}`;

  const iconBtnStyle = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 38, height: 38, background: 'transparent', border: `1px solid ${BDR}`, borderRadius: 8, cursor: 'pointer', padding: 0 };

  return (
    <div style={{ background: `linear-gradient(135deg, ${BG2}, ${BG3})`, border: '1px solid rgba(255,255,255,0.14)', borderRadius: 10, padding: '0.85rem 1rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <code style={{ fontSize: '0.78rem', color: TXT, background: 'rgba(255,255,255,0.06)', padding: '3px 8px', borderRadius: 5 }}>{profileUrl}</code>
        <button
          onClick={handleCopy}
          style={{ background: copied ? 'rgba(255,0,144,0.15)' : 'transparent', border: `1px solid ${copied ? ORG : BDR}`, color: copied ? ORG : MUT, padding: '2px 8px', borderRadius: 5, fontSize: '0.68rem', cursor: 'pointer', minWidth: 46, transition: 'all 0.15s ease' }}
        >
          {copied ? 'Copied!' : 'Copy'}
        </button>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {canNativeShare && (
          <button onClick={handleNativeShare} title="Share…" aria-label="Share" style={iconBtnStyle}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={ORG} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/>
              <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>
            </svg>
          </button>
        )}
        <a href={fbShareUrl} target="_blank" rel="noopener noreferrer" title="Share on Facebook" aria-label="Share on Facebook" style={iconBtnStyle}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill={ORG}>
            <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
          </svg>
        </a>
        <a href={xShareUrl} target="_blank" rel="noopener noreferrer" title="Share on X" aria-label="Share on X" style={iconBtnStyle}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill={ORG}>
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
          </svg>
        </a>
        <button onClick={handleCopy} title="Copy link to share on Instagram" aria-label="Copy link to share on Instagram" style={iconBtnStyle}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill={ORG}>
            <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.012-3.584.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.44.645-1.44 1.44s.645 1.44 1.44 1.44 1.44-.644 1.44-1.44-.644-1.44-1.44-1.44z"/>
          </svg>
        </button>
        <button onClick={handleCopy} title="Copy link to share on TikTok" aria-label="Copy link to share on TikTok" style={iconBtnStyle}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill={ORG}>
            <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/>
          </svg>
        </button>
        <a href={waShareUrl} target="_blank" rel="noopener noreferrer" title="Share on WhatsApp" aria-label="Share on WhatsApp" style={iconBtnStyle}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill={ORG}>
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
          </svg>
        </a>
      </div>
    </div>
  );
}

// ——— Main Page ———

// ——— Club distances (individual/simulator accounts) ———
// Stored on the clubs row (jsonb) as the numbers the player entered plus the
// unit they entered them in, e.g. { unit: 'm', driver: 230, iron7: 140 }.
// A missing club key means "not set"; a missing unit means yards.
// To add or rename a club, edit CLUB_GROUPS — the form, bars and save
// logic all derive from it.
const CLUB_GROUPS = [
  {
    label: 'Driver, Woods & Hybrid',
    clubs: [
      { key: 'driver', label: 'Driver' },
      { key: 'wood3', label: '3 Wood' },
      { key: 'wood5', label: '5 Wood' },
      { key: 'hybrid', label: 'Hybrid' },
    ],
  },
  {
    label: 'Irons & Wedges',
    clubs: [
      { key: 'iron4', label: '4 Iron' },
      { key: 'iron5', label: '5 Iron' },
      { key: 'iron6', label: '6 Iron' },
      { key: 'iron7', label: '7 Iron' },
      { key: 'iron8', label: '8 Iron' },
      { key: 'iron9', label: '9 Iron' },
      { key: 'pw', label: 'PW' },
      { key: 'sw', label: 'SW' },
    ],
  },
];
const ALL_CLUBS = CLUB_GROUPS.flatMap((g) => g.clubs);
const YDS_PER_M = 1.09361;
// ~450 yds upper bound, expressed in each unit
const MAX_CLUB_DISTANCE = { yds: 450, m: 411 };
const UNIT_LABEL = { yds: 'Yards', m: 'Meters' };

// Column may come back as a parsed object (jsonb) or a JSON string (text).
function parseClubDistances(raw) {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try { return JSON.parse(raw) || {}; } catch { return {}; }
  }
  return typeof raw === 'object' ? raw : {};
}

function convertDistance(n, from, to) {
  if (from === to) return n;
  const out = from === 'yds' ? n / YDS_PER_M : n * YDS_PER_M;
  return Math.max(1, Math.round(out));
}

function ClubDistancesCard({ club, onSave }) {
  const saved = parseClubDistances(club?.clubDistances);
  const savedUnit = saved.unit === 'm' ? 'm' : 'yds';
  const toForm = (d) => Object.fromEntries(ALL_CLUBS.map((c) => [c.key, d[c.key] != null ? String(d[c.key]) : '']));
  const savedForm = toForm(saved);
  const savedKey = JSON.stringify(saved);

  const [unit, setUnit] = useState(savedUnit);
  const [form, setForm] = useState(savedForm);
  const [touched, setTouched] = useState(false); // any manual edit since last sync
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState(''); // '' | 'saved'
  const [error, setError] = useState('');
  const [showShortcut, setShowShortcut] = useState(false);
  const [platform, setPlatform] = useState('desktop'); // 'ios' | 'android' | 'desktop'
  const [linkCopied, setLinkCopied] = useState(false);

  const SHORTCUT_HASH = 'club-distances';

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const ua = navigator.userAgent || '';
    const isIos = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    setPlatform(isIos ? 'ios' : /Android/i.test(ua) ? 'android' : 'desktop');

    // Opened via a saved shortcut (/dashboard#club-distances) — the card
    // only mounts after the dashboard has loaded, so the browser's own
    // hash-scroll has already missed it. Scroll to it manually.
    if (window.location.hash === `#${SHORTCUT_HASH}`) {
      requestAnimationFrame(() => document.getElementById(SHORTCUT_HASH)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  }, []);

  const toggleShortcut = () => {
    const next = !showShortcut;
    setShowShortcut(next);
    // Put the hash in the address bar so "Add to Home Screen" saves a link
    // straight to this card rather than the top of the dashboard.
    if (next && typeof window !== 'undefined') {
      window.history.replaceState(null, '', `${window.location.pathname}#${SHORTCUT_HASH}`);
    }
  };

  const copyShortcutLink = async () => {
    const url = `${window.location.origin}/dashboard#${SHORTCUT_HASH}`;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(url);
      } else {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch { /* non-critical */ }
  };

  // Re-sync when the saved value changes (after a save or a fresh load).
  useEffect(() => {
    const d = parseClubDistances(club?.clubDistances);
    setUnit(d.unit === 'm' ? 'm' : 'yds');
    setForm(toForm(d));
    setTouched(false);
  }, [savedKey]);

  const dirty = unit !== savedUnit || ALL_CLUBS.some((c) => (form[c.key] || '') !== (savedForm[c.key] || ''));
  const filled = ALL_CLUBS.filter((c) => form[c.key] !== '').length;
  const maxDist = Math.max(0, ...ALL_CLUBS.map((c) => Number(form[c.key]) || 0));
  const unitShort = unit === 'm' ? 'm' : 'yds';

  const handleChange = (key, raw) => {
    const digits = raw.replace(/\D/g, '').slice(0, 3);
    setForm((f) => ({ ...f, [key]: digits }));
    setTouched(true);
    setStatus('');
    setError('');
  };

  const handleUnitChange = (next) => {
    if (next === unit) return;
    setError('');
    setStatus('');
    // Flipping back to the saved unit with no edits in between: restore the
    // exact saved numbers instead of round-tripping through conversion.
    if (next === savedUnit && !touched) {
      setForm(savedForm);
    } else {
      setForm((f) => Object.fromEntries(ALL_CLUBS.map((c) => {
        const n = Number(f[c.key]);
        return [c.key, f[c.key] === '' || !n ? '' : String(convertDistance(n, unit, next))];
      })));
    }
    setUnit(next);
  };

  const handleSave = async () => {
    const out = { unit };
    for (const c of ALL_CLUBS) {
      const v = form[c.key];
      if (v === '') continue;
      const n = Number(v);
      if (!Number.isFinite(n) || n <= 0 || n > MAX_CLUB_DISTANCE[unit]) {
        setError(`${c.label}: enter a distance between 1 and ${MAX_CLUB_DISTANCE[unit]} ${unitShort}.`);
        return;
      }
      out[c.key] = Math.round(n);
    }
    setSaving(true);
    setError('');
    const err = await onSave(out);
    setSaving(false);
    if (err) setError(err);
    else { setStatus('saved'); setTouched(false); }
  };

  const handleReset = () => {
    setUnit(savedUnit);
    setForm(savedForm);
    setTouched(false);
    setStatus('');
    setError('');
  };

  return (
    <div id={SHORTCUT_HASH} style={{ background: BG2, border: `1px solid ${BDR}`, borderRadius: 10, padding: '1.25rem 1.5rem', scrollMarginTop: 80 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 4 }}>
        <h2 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700, color: TXT }}>My Club Distances</h2>
        <div role="group" aria-label="Distance unit" style={{ display: 'inline-flex', border: `1px solid ${BDR}`, borderRadius: 6, overflow: 'hidden' }}>
          {['yds', 'm'].map((u) => (
            <button
              key={u}
              onClick={() => handleUnitChange(u)}
              aria-pressed={unit === u}
              style={{ background: unit === u ? ORG : 'transparent', color: unit === u ? '#fff' : MUT, border: 'none', padding: '0.3rem 0.8rem', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer', borderRadius: 8 }}>
              {UNIT_LABEL[u]}
            </button>
          ))}
        </div>
      </div>
      <p style={{ margin: '0 0 6px', fontSize: '0.82rem', color: MUT, lineHeight: 1.6 }}>
        Your typical distance with each club, in {UNIT_LABEL[unit].toLowerCase()}. Leave any club blank if you don&apos;t carry it. Switching units converts the numbers below.
      </p>
      <p style={{ margin: '0 0 16px', fontSize: '0.72rem', color: DIM }}>{filled} of {ALL_CLUBS.length} clubs set</p>

      {CLUB_GROUPS.map((group) => (
        <div key={group.label} style={{ marginBottom: 14 }}>
          <div style={{ fontSize: '0.68rem', color: MUT, marginBottom: 8 }}>{group.label}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: '0.65rem' }}>
            {group.clubs.map((c) => {
              const n = Number(form[c.key]) || 0;
              const pct = maxDist > 0 ? Math.round((n / maxDist) * 100) : 0;
              return (
                <label key={c.key} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <span style={{ fontSize: '0.75rem', color: TXT, fontWeight: 600 }}>{c.label}</span>
                  <div style={{ position: 'relative' }}>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={form[c.key]}
                      onChange={(e) => handleChange(c.key, e.target.value)}
                      placeholder="—"
                      aria-label={`${c.label} distance in ${UNIT_LABEL[unit].toLowerCase()}`}
                      style={{ width: '100%', boxSizing: 'border-box', background: BG3, border: `1px solid ${BDR}`, borderRadius: 6, padding: '0.5rem 2.2rem 0.5rem 0.7rem', color: TXT, fontSize: '0.9rem', outline: 'none' }}
                    />
                    <span style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', fontSize: '0.68rem', color: DIM, pointerEvents: 'none' }}>{unitShort}</span>
                  </div>
                  <div style={{ height: 3, background: BG3, borderRadius: 2, overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: ORG, transition: 'width 0.2s ease' }} />
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      ))}

      {error && <p style={{ margin: '4px 0 10px', fontSize: '0.8rem', color: '#f87171' }}>{error}</p>}

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <button
          onClick={handleSave}
          disabled={!dirty || saving}
          style={{ background: dirty ? ORG : BG3, color: dirty ? '#fff' : DIM, border: 'none', fontWeight: 700, padding: '0.5rem 1.1rem', borderRadius: 6, cursor: dirty && !saving ? 'pointer' : 'default', fontSize: '0.82rem' }}>
          {saving ? 'Saving…' : 'Save Distances'}
        </button>
        {dirty && !saving && (
          <button onClick={handleReset} style={{ background: 'transparent', border: `1px solid ${BDR}`, color: MUT, padding: '0.5rem 1rem', borderRadius: 6, cursor: 'pointer', fontSize: '0.82rem' }}>
            Discard changes
          </button>
        )}
        {status === 'saved' && !dirty && <span style={{ fontSize: '0.8rem', color: '#4ade80' }}>✓ Saved</span>}
        <a
          href="/submit"
          style={{ marginLeft: 'auto', background: 'transparent', border: '1px solid rgba(255,255,255,0.14)', color: ORG, fontWeight: 700, padding: '0.5rem 1.1rem', borderRadius: 6, textDecoration: 'none', fontSize: '0.82rem', whiteSpace: 'nowrap' }}>
          Submit a drive
        </a>
      </div>

      {/* Shortcut — lets players jump straight back here to update distances */}
      <div style={{ marginTop: 16, paddingTop: 14, borderTop: `1px solid ${BDR}` }}>
        <button
          onClick={toggleShortcut}
          aria-expanded={showShortcut}
          style={{ background: 'transparent', border: 'none', padding: 0, color: ORG, fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer', borderRadius: 8 }}>
          {showShortcut ? '− Hide shortcut' : '+ Save a shortcut to update these quickly'}
        </button>

        {showShortcut && (
          <div style={{ marginTop: 12, background: BG3, border: `1px solid ${BDR}`, borderRadius: 8, padding: '0.9rem 1rem', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <img src="/apple-touch-icon.png" alt="" width={44} height={44} style={{ borderRadius: 10, flexShrink: 0, background: BG2 }} />
            <div style={{ fontSize: '0.8rem', color: MUT, lineHeight: 1.6 }}>
              {platform === 'ios' && (
                <ol style={{ margin: 0, paddingLeft: '1.1rem' }}>
                  <li>In Safari, tap the <strong style={{ color: TXT }}>Share</strong> button.</li>
                  <li>Choose <strong style={{ color: TXT }}>Add to Home Screen</strong>.</li>
                  <li>Tap <strong style={{ color: TXT }}>Add</strong> — it&apos;ll appear with the RB icon.</li>
                </ol>
              )}
              {platform === 'android' && (
                <ol style={{ margin: 0, paddingLeft: '1.1rem' }}>
                  <li>In Chrome, tap the <strong style={{ color: TXT }}>⋮</strong> menu.</li>
                  <li>Choose <strong style={{ color: TXT }}>Add to Home screen</strong>.</li>
                  <li>Confirm — it&apos;ll appear with the RB icon.</li>
                </ol>
              )}
              {platform === 'desktop' && (
                <p style={{ margin: 0 }}>
                  Bookmark this page (<strong style={{ color: TXT }}>Ctrl/Cmd + D</strong>), or copy the link and open it on your phone to add it to your home screen.
                </p>
              )}
              <button
                onClick={copyShortcutLink}
                style={{ marginTop: 10, background: 'transparent', border: `1px solid ${BDR}`, color: TXT, padding: '0.35rem 0.8rem', borderRadius: 6, cursor: 'pointer', fontSize: '0.75rem' }}>
                {linkCopied ? 'Copied!' : 'Copy link'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Where the "Create knockout event" button sends venues (the knockout venue
// dashboard, where events are created and listed).
const KNOCKOUT_CREATE_PATH = '/knockout/dashboard';

// The three things a venue comes here for, as obvious buttons at the very top:
// 1) their own leaderboard, 2) managing knockout events, 3) their TV/share link.
function VenueQuickActions({ club, onSetLink }) {
  const [copied, setCopied] = useState(false);
  const slug = club?.customSlug || nameToSlug(club?.courseName);
  const leaderboardPath = slug ? `/clubs/${slug}` : null;
  const displayUrl = club?.customSlug ? `rippingbombs.com/venue-display/${club.customSlug}` : null;

  const handleCopy = async () => {
    const text = `https://${displayUrl}`;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch (err) {
      console.error('Copy failed:', err);
    }
  };

  const card = { background: `linear-gradient(135deg, ${BG2}, ${BG3})`, border: `1px solid ${BDR}`, borderRadius: 10, padding: '1rem 1.1rem', display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 };
  const title = { fontSize: '0.95rem', fontWeight: 800, color: TXT };
  const sub = { margin: 0, fontSize: '0.78rem', color: MUT, lineHeight: 1.45 };
  const primaryBtn = { display: 'block', boxSizing: 'border-box', textAlign: 'center', background: ORG, color: '#000', fontWeight: 800, fontSize: '0.88rem', padding: '0.7rem 1rem', borderRadius: 8, textDecoration: 'none', border: `1px solid ${ORG}`, cursor: 'pointer', whiteSpace: 'nowrap' };
  const ghostBtn = { boxSizing: 'border-box', background: 'transparent', border: `1px solid ${BDR}`, color: TXT, padding: '0.7rem 1rem', borderRadius: 8, fontSize: '0.88rem', textDecoration: 'none', cursor: 'pointer', textAlign: 'center', whiteSpace: 'nowrap' };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '0.85rem' }}>
      {/* 1. Venue's own leaderboard */}
      <div style={card}>
        <div>
          <div style={title}>Your Leaderboard</div>
          <p style={sub}>The public page for {club?.courseName || 'your venue'}.</p>
        </div>
        {leaderboardPath ? (
          <a href={leaderboardPath} target="_blank" rel="noopener noreferrer" style={{ ...primaryBtn, marginTop: 'auto' }}>View leaderboard</a>
        ) : (
          <button onClick={onSetLink} style={{ ...primaryBtn, marginTop: 'auto' }}>Set up your page</button>
        )}
      </div>

      {/* 2. Manage knockout events */}
      <div style={card}>
        <div>
          <div style={title}>Knockout Events</div>
          <p style={sub}>
            Run head-to-head longest drive competitions at your venue.{' '}
            <a href="/knockout-setup-guide" target="_blank" rel="noopener noreferrer" style={{ color: MUT, textDecoration: 'underline', whiteSpace: 'nowrap' }}>See how it works</a>
          </p>
        </div>
        <a href={KNOCKOUT_CREATE_PATH} style={{ ...primaryBtn, marginTop: 'auto' }}>Create / manage</a>
      </div>

      {/* 3. TV display / share link */}
      <div style={card}>
        <div>
          <div style={title}>TV Display &amp; Share</div>
          <p style={sub}>Your live leaderboard link for a screen at the venue, or to share.</p>
        </div>
        {displayUrl ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 'auto' }}>
            <code style={{ fontSize: '0.74rem', color: TXT, background: 'rgba(255,255,255,0.06)', padding: '6px 8px', borderRadius: 5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{displayUrl}</code>
            <div style={{ display: 'flex', gap: 8 }}>
              <a href={`https://${displayUrl}`} target="_blank" rel="noopener noreferrer" style={{ ...primaryBtn, flex: 1 }}>Open</a>
              <button onClick={handleCopy} style={{ ...ghostBtn, flex: 1, color: copied ? ORG : TXT, borderColor: copied ? ORG : BDR }}>{copied ? 'Copied!' : 'Copy link'}</button>
            </div>
          </div>
        ) : (
          <button onClick={onSetLink} style={{ ...primaryBtn, marginTop: 'auto' }}>Set your custom link</button>
        )}
      </div>
    </div>
  );
}

// A titled row that shows its content only when clicked. Content isn't built
// until the first open (so closed sections cost nothing on load), then stays
// mounted, so it keeps its state and doesn't refetch on every open.
function Collapsible({ title, hint, defaultOpen = false, children }) {
  const [open, setOpen] = useState(defaultOpen);
  // Content mounts the first time the section is opened, then stays mounted.
  const [seen, setSeen] = useState(defaultOpen);
  const toggle = () => { if (!open) setSeen(true); setOpen(!open); };
  return (
    <div>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, background: 'transparent', border: 'none', borderBottom: `1px solid ${BDR}`, color: TXT, padding: '0.75rem 0.1rem', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' }}
      >
        <span style={{ fontSize: '0.9rem', fontWeight: 700 }}>{title}</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 10, color: DIM, fontSize: '0.75rem' }}>
          {hint && <span>{hint}</span>}
          <span aria-hidden style={{ display: 'inline-block', transition: 'transform .15s', transform: open ? 'rotate(180deg)' : 'none', fontSize: '0.7rem' }}>▾</span>
        </span>
      </button>
      <div style={{ display: open ? 'flex' : 'none', flexDirection: 'column', gap: '0.85rem', paddingTop: '0.85rem' }}>
        {seen && children}
      </div>
    </div>
  );
}

// Individual/simulator accounts: the leaderboards this person runs (friends,
// family, colleagues, a committee...). Each one is its own `clubs` row owned
// by this account — "Manage" opens it in the normal leaderboard dashboard.
function MyLeaderboardsCard({ club, onManage }) {
  const [boards, setBoards] = useState(null);

  useEffect(() => {
    let alive = true;
    q(supabase.from('clubs').select(CLUBS_SAFE_COLUMNS).eq('ownerId', club.id), 'my leaderboards')
      .then(({ data }) => { if (alive) setBoards(data || []); });
    return () => { alive = false; };
  }, [club.id]);

  const hasBoards = boards && boards.length > 0;
  const card = { background: `linear-gradient(135deg, ${BG2}, ${BG3})`, border: `1px solid ${BDR}`, borderRadius: 10, padding: '1rem 1.1rem', display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 };
  const smallBtn = { background: 'transparent', border: `1px solid ${BDR}`, color: TXT, padding: '0.35rem 0.8rem', borderRadius: 6, fontSize: '0.78rem', textDecoration: 'none', cursor: 'pointer' };

  return (
    <div style={card}>
      <div style={{ fontSize: '0.95rem', fontWeight: 800, color: TXT }}>
        {hasBoards ? 'Your leaderboards' : 'Run your own leaderboard'}
      </div>
      {!hasBoards && (
        <p style={{ margin: 0, fontSize: '0.78rem', color: MUT, lineHeight: 1.45 }}>
          Set one up for your friends, family, work colleagues or an event. It&apos;s free to start and takes about a minute.
        </p>
      )}

      {hasBoards && boards.map((b) => {
        const slug = b.customSlug || nameToSlug(b.courseName);
        return (
          <div key={b.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ color: TXT, fontSize: '0.88rem', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis' }}>{b.courseName}</div>
              <div style={{ color: DIM, fontSize: '0.72rem' }}>{b.location}</div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              {slug && <a href={`/clubs/${slug}`} target="_blank" rel="noopener noreferrer" style={smallBtn}>View</a>}
              {typeof onManage === 'function' && <button type="button" onClick={() => onManage(b)} style={{ ...smallBtn, borderColor: ORG, color: ORG }}>Manage</button>}
            </div>
          </div>
        );
      })}

      <a href="/setup-leaderboard" style={{ display: 'block', boxSizing: 'border-box', textAlign: 'center', background: hasBoards ? 'transparent' : ORG, color: hasBoards ? TXT : '#000', fontWeight: 800, fontSize: '0.88rem', padding: '0.7rem 1rem', borderRadius: 8, textDecoration: 'none', border: `1px solid ${hasBoards ? BDR : ORG}` }}>
        {hasBoards ? 'Create another leaderboard' : 'Create a leaderboard'}
      </a>
    </div>
  );
}

export default function DashboardPage({ onImpersonate }) {
  const router = useRouter();
  const [club, setClub] = useState(null);
  const [entries, setEntries] = useState([]);
  const [primaryCategory, setPrimaryCategory] = useState(null);
  const [rank, setRank] = useState(null);
  const [totalClubs, setTotalClubs] = useState(null);
  const [globalAvgBest, setGlobalAvgBest] = useState(null);
  const [countryRank, setCountryRank] = useState(null);
  const [countryTotal, setCountryTotal] = useState(null);
  const [myVenueRank, setMyVenueRank] = useState(null);
  const [myVenueTotal, setMyVenueTotal] = useState(null);
  const [myVenueName, setMyVenueName] = useState(null);
  const [ageGroupRank, setAgeGroupRank] = useState(null);
  const [ageGroupTotal, setAgeGroupTotal] = useState(null);
  const [ageGroupLabel, setAgeGroupLabel] = useState(null);
  const [hcpGroupRank, setHcpGroupRank] = useState(null);
  const [hcpGroupTotal, setHcpGroupTotal] = useState(null);
  const [hcpGroupLabel, setHcpGroupLabel] = useState(null);
  const [venueRank, setVenueRank] = useState(null);
  const [venueTotalRanked, setVenueTotalRanked] = useState(null);
  const [venueScorePercentile, setVenueScorePercentile] = useState(null);
  const [venueCategoriesCounted, setVenueCategoriesCounted] = useState(0);
  const [weeklyData, setWeeklyData] = useState(null);
  const [weeklyCategoryLeaders, setWeeklyCategoryLeaders] = useState([]);
  // League chase card (individual/simulator accounts): idle → loading → ranked/final/unranked,
  // or 'teaser' before the league is live. See loadChase below.
  const [chase, setChase] = useState({ status: 'idle' });
  const [venueEvents, setVenueEvents] = useState({ current: [], previous: [] });
  const [loading, setLoading] = useState(true);
  const [loadWarning, setLoadWarning] = useState('');
  const loadSeq = useRef(0);
  const [showModal, setShowModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  // Deep link from submit.jsx's "Complete Profile" button (?edit=1) — opens
  // straight into the edit modal instead of leaving the person to find the
  // button themselves.
    useEffect(() => {
    const raw = typeof window !== 'undefined' && localStorage.getItem('rb_club');
    if (raw) {
      let parsed;
      try { parsed = JSON.parse(raw); } catch { router.replace('/login'); return; }
      loadData(parsed);
      return;
    }

    // No rb_club yet — this can legitimately happen right after a Google
    // sign-in redirect, where _app.jsx's session hydration (which writes
    // rb_club) is still an in-flight async call when this page mounts.
    // Goes through /api/auth/sync-google (service-role) rather than
    // querying clubs directly, so it can link an existing password
    // account by email (an UPDATE) instead of just reading — a plain
    // select here would never find a brand-new Google sign-in's row.
    (async () => {
      const { data } = await supabase.auth.getSession();
      const session = data?.session;
      if (!session?.access_token) { router.replace('/login'); return; }

      try {
        const res = await fetch('/api/auth/sync-google', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
          },
        });
        if (!res.ok) { router.replace('/login'); return; }
        const org = await res.json();
        if (!org) { router.replace('/login'); return; }

        localStorage.setItem('rb_club', JSON.stringify(org));
        loadData(org);
      } catch {
        router.replace('/login');
      }
    })();
  }, []);

  const loadData = async (clubData) => {
    const seq = ++loadSeq.current;
    const stale = () => seq !== loadSeq.current;
    if (!club) setLoading(true);
    setLoadWarning('');

    // ——— Phase 1: only what the page needs to draw. Both requests run at
    // the same time, and nothing else blocks the first paint. ———
    const [clubRes, entriesRes] = await Promise.all([
      q(supabase.from('clubs').select(CLUBS_SAFE_COLUMNS).eq('id', clubData.id).maybeSingle(), 'club row'),
      q(supabase.from('entries').select('*').eq('orgId', clubData.id), 'own entries'),
    ]);
    if (stale()) return;

    // A failed or timed-out request is not the same as "account deleted" —
    // only a clean empty result means the account is gone, otherwise keep
    // the cached session so the person isn't logged out at random.
    const freshClub = clubRes.data || (clubRes.error ? clubData : null);
    if (!freshClub) {
      localStorage.removeItem('rb_club');
      router.replace('/login');
      return;
    }
    setClub(freshClub);

    const acctType = freshClub.accountType || clubData.accountType;
    const isClubAcct = acctType === 'club';

    if (entriesRes.error) setLoadWarning("Your drives took too long to load, so some numbers below may be missing. Refresh the page to try again.");

    // Custom events (club accounts) — not needed for first paint.
    if (isClubAcct) {
      Promise.resolve(getVenueEvents(clubData.id))
        .then((ev) => { if (!stale() && ev) setVenueEvents(ev); })
        .catch(() => { /* non-critical */ });
    }

    // Drives flagged "more evidence required" are not counted in the dashboard's stats or ranks.
    const clubEntries = (entriesRes.data || []).filter((e) => !e.evidence_required);
    const sorted = clubEntries.slice().sort((a, b) => Number(b.dist) - Number(a.dist));
    setEntries(sorted);

    const mostRecent = clubEntries
      .slice()
      .sort((a, b) => new Date(b.date) - new Date(a.date))[0];
    setPrimaryCategory(mostRecent ? getCategory(mostRecent, bestDistByPlayer(clubEntries)) : getCategoryFromProfile(freshClub || clubData));

    setLoading(false);

    // League chase card — runs alongside phase 2 and never blocks it.
    if (acctType === 'simulator') loadChase(freshClub, stale);

    // ——— Phase 2: rankings and weekly leaderboard. Everything independent
    // runs in parallel, and one single read of the entries table replaces
    // the three separate full-table reads this used to do. If any of it is
    // slow or fails, the rest of the dashboard is already on screen. ———
    const weekStart = getWeekStart();
    const weekEnd = getWeekEnd(weekStart);
    const myCountry = freshClub.country || clubData.country;
    const myVenue = sorted[0]?.courseName;
    const needAll = isClubAcct || sorted.length > 0;

    const weeklyP = (async () => {
      const wk = await q(
        supabase.from('entries')
          .select('orgId, dist, age, hcp, gender, date, player, club, evidence_required')
          .gte('date', weekStart.toISOString())
          .lt('date', weekEnd.toISOString()),
        'weekly entries'
      );
      const rows = (wk.data || []).filter((e) => !e.evidence_required);
      const ids = [...new Set(rows.map((e) => e.orgId))];
      const orgs = ids.length
        ? (await q(supabase.from('clubs').select('id, courseName, fullName, avatarUrl, country').in('id', ids), 'weekly orgs')).data || []
        : [];
      return { rows, orgs, failed: !!wk.error };
    })();

    const [allRes, countryRes, venueRes, venueRowsRes, weekly] = await Promise.all([
      needAll ? q(supabase.from('entries').select('orgId, dist, age, hcp, gender, player, evidence_required'), 'all entries') : Promise.resolve({ data: null }),
      sorted.length > 0 && myCountry ? q(supabase.from('clubs').select('id').eq('country', myCountry), 'country accounts') : Promise.resolve({ data: null }),
      sorted.length > 0 && myVenue ? q(supabase.from('entries').select('orgId, dist, evidence_required').eq('courseName', myVenue), 'venue entries') : Promise.resolve({ data: null }),
      isClubAcct ? q(supabase.from('clubs').select('id').eq('accountType', 'club'), 'venue accounts') : Promise.resolve({ data: null }),
      weeklyP,
    ]);
    if (stale()) return;

    const allEntries = allRes.data ? allRes.data.filter((e) => !e.evidence_required) : allRes.data;
    // Longest drive per player across the platform: Bomb Squad membership is based on it.
    // (This week's rows are included too, so it still works when allEntries wasn't loaded.)
    const platformBest = bestDistByPlayer([...(allEntries || []), ...(weekly.rows || [])]);

    // Global / country / venue / age-group / handicap-group rank
    if (allEntries && sorted.length > 0) {
      const myBest = Number(sorted[0].dist);
      const bestPerClub = {};
      allEntries.forEach((e) => {
        const d = Number(e.dist);
        if (!bestPerClub[e.orgId] || d > bestPerClub[e.orgId]) bestPerClub[e.orgId] = d;
      });
      const allBests = Object.values(bestPerClub);
      const beatenBy = Object.entries(bestPerClub).filter(([id, d]) => id !== clubData.id && d > myBest).length;
      setRank(beatenBy + 1);
      setTotalClubs(allBests.length);
      setGlobalAvgBest(avg(allBests));

      if (myCountry && countryRes.data) {
        const countryIds = new Set(countryRes.data.map((o) => o.id));
        countryIds.add(clubData.id); // guard in case this account's own row lags the query
        const countryBests = Object.entries(bestPerClub).filter(([id]) => countryIds.has(id));
        const countryBeatenBy = countryBests.filter(([id, d]) => id !== clubData.id && d > myBest).length;
        setCountryRank(countryBeatenBy + 1);
        setCountryTotal(countryBests.length);
      }

      if (myVenue && venueRes.data) {
        const bestPerVenueAccount = {};
        venueRes.data.filter((e) => !e.evidence_required).forEach((e) => {
          const d = Number(e.dist);
          if (!bestPerVenueAccount[e.orgId] || d > bestPerVenueAccount[e.orgId]) bestPerVenueAccount[e.orgId] = d;
        });
        const venueBeatenBy = Object.entries(bestPerVenueAccount).filter(([id, d]) => id !== clubData.id && d > myBest).length;
        setMyVenueRank(venueBeatenBy + 1);
        setMyVenueTotal(Object.keys(bestPerVenueAccount).length);
        setMyVenueName(myVenue);
      }

      // Age Group / Handicap Group rank — individual/simulator accounts only
      if (!isClubAcct && mostRecent) {
        const bandRank = (value, bands, field, setRankFn, setTotalFn, setLabelFn) => {
          const myBand = getBand(value, bands);
          if (!myBand) return;
          const bestPerAccount = {};
          allEntries.forEach((e) => {
            const b = getBand(e[field], bands);
            if (!b || b.label !== myBand.label) return;
            const d = Number(e.dist);
            if (!bestPerAccount[e.orgId] || d > bestPerAccount[e.orgId]) bestPerAccount[e.orgId] = d;
          });
          const accounts = Object.entries(bestPerAccount);
          if (accounts.length >= MIN_BAND_SIZE) {
            const beaten = accounts.filter(([id, d]) => id !== clubData.id && d > myBest).length;
            setRankFn(beaten + 1);
            setTotalFn(accounts.length);
            setLabelFn(myBand.label);
          }
        };
        bandRank(mostRecent.age, AGE_BANDS, 'age', setAgeGroupRank, setAgeGroupTotal, setAgeGroupLabel);
        bandRank(mostRecent.hcp, HCP_BANDS, 'hcp', setHcpGroupRank, setHcpGroupTotal, setHcpGroupLabel);
      }
    }

    // Venue global composite rank (club accounts only) — see the note on how
    // this is built: per-category percentile, averaged across categories.
    if (isClubAcct && allEntries && venueRowsRes.data) {
      const MIN_DRIVES_PER_CATEGORY = 3;
      const CATEGORY_KEYS = ['bomb400', 'bomb300', 'men', 'women', 'under12', 'youth'];
      const venueIds = new Set(venueRowsRes.data.map((v) => v.id));
      const venueSideEntries = allEntries.filter((e) => venueIds.has(e.orgId));

      const perCategory = {};
      CATEGORY_KEYS.forEach((key) => { perCategory[key] = {}; });
      venueSideEntries.forEach((e) => {
        const bucket = perCategory[getCategory(e, platformBest)];
        if (!bucket) return;
        const d = Number(e.dist);
        if (!bucket[e.orgId]) bucket[e.orgId] = { best: d, count: 1 };
        else {
          bucket[e.orgId].count += 1;
          if (d > bucket[e.orgId].best) bucket[e.orgId].best = d;
        }
      });

      const venuePercentiles = {};
      CATEGORY_KEYS.forEach((key) => {
        const eligible = Object.entries(perCategory[key]).filter(([, v]) => v.count >= MIN_DRIVES_PER_CATEGORY);
        const n = eligible.length;
        if (n === 0) return;
        eligible
          .sort((a, b) => b[1].best - a[1].best)
          .forEach(([orgId], idx) => {
            if (!venuePercentiles[orgId]) venuePercentiles[orgId] = [];
            venuePercentiles[orgId].push(((idx + 1) / n) * 100);
          });
      });

      const composite = {};
      Object.entries(venuePercentiles).forEach(([orgId, arr]) => {
        composite[orgId] = arr.reduce((s, v) => s + v, 0) / arr.length;
      });
      const compositeRanked = Object.entries(composite).sort((a, b) => a[1] - b[1]);
      const myIndex = compositeRanked.findIndex(([orgId]) => orgId === clubData.id);

      setVenueTotalRanked(compositeRanked.length || null);
      if (myIndex >= 0) {
        setVenueRank(myIndex + 1);
        setVenueScorePercentile(Math.round(composite[clubData.id]));
        setVenueCategoriesCounted(venuePercentiles[clubData.id].length);
      } else {
        setVenueRank(null);
        setVenueScorePercentile(null);
        setVenueCategoriesCounted(0);
      }
    }

    // ——— Weekly leaderboard, split by category, Monday-start week ———
    if (weekly.failed) return; // leave the weekly section out rather than show a wrong "no drives" state
    const weeklyAllEntries = weekly.rows;
    const weeklyOrgMap = new Map(weekly.orgs.map((o) => [o.id, o]));

    const myWeeklyEntries = clubEntries
      .filter((e) => {
        const t = new Date(e.date).getTime();
        return t >= weekStart.getTime() && t < weekEnd.getTime();
      })
      .sort((a, b) => Number(b.dist) - Number(a.dist));

    if (isClubAcct) {
      const CATEGORY_KEYS = ['bomb400', 'bomb300', 'men', 'women', 'under12', 'youth'];
      setWeeklyCategoryLeaders(CATEGORY_KEYS.map((key) => ({
        key,
        label: getCategoryLabel(key),
        // One row per player (best drive that week). A venue logs drives for
        // many players under one orgId, so the key is orgId + player name.
        top3: Object.values(
          weeklyAllEntries
            .filter((e) => getCategory(e, platformBest) === key)
            .reduce((best, e) => {
              const k = `${e.orgId}|${String(e.player || '').trim().toLowerCase()}`;
              if (!best[k] || Number(e.dist) > Number(best[k].dist)) best[k] = e;
              return best;
            }, {})
        )
          .sort((a, b) => Number(b.dist) - Number(a.dist))
          .slice(0, 3)
          .map((e) => ({ ...e, org: weeklyOrgMap.get(e.orgId) })),
      })));
    }

    const bestPerAccountFor = (category) => {
      const best = {};
      weeklyAllEntries.forEach((e) => {
        if (category && getCategory(e, platformBest) !== category) return;
        const d = Number(e.dist);
        if (!best[e.orgId] || d > Number(best[e.orgId].dist)) best[e.orgId] = e;
      });
      return Object.values(best).sort((a, b) => Number(b.dist) - Number(a.dist));
    };

    if (myWeeklyEntries.length === 0) {
      // Not submitted yet this week: use their known category (most recent
      // entry, else profile) so the widget still reads correctly.
      const knownCategory = mostRecent ? getCategory(mostRecent, platformBest) : getCategoryFromProfile(clubData);
      const ranked = bestPerAccountFor(knownCategory);
      setWeeklyData({
        weekStart, weekEnd, hasSubmitted: false, category: knownCategory, myBest: null, rank: null,
        total: ranked.length,
        top5: ranked.slice(0, 5).map((e) => ({ ...e, org: weeklyOrgMap.get(e.orgId) })),
        clubId: clubData.id,
      });
    } else {
      const myBestEntry = myWeeklyEntries[0];
      const category = getCategory(myBestEntry, platformBest);
      const ranked = bestPerAccountFor(category);
      const myIndex = ranked.findIndex((e) => e.orgId === clubData.id);
      setWeeklyData({
        weekStart, weekEnd, hasSubmitted: true, category, myBest: Number(myBestEntry.dist),
        rank: myIndex >= 0 ? myIndex + 1 : ranked.length + 1,
        total: ranked.length,
        top5: ranked.slice(0, 5).map((e) => ({ ...e, org: weeklyOrgMap.get(e.orgId) })),
        clubId: clubData.id,
      });
    }
  };

  // ——— League chase card ———
  // Before the league is live (and without ?preview=1, same switch the standings page
  // uses) this only needs the launch date for the teaser. Once live it pulls this
  // tournament's entries and runs the SAME computeStandings the public standings page
  // runs, so the dashboard can never disagree with it, then lib/playerChase turns the
  // rows into this player's "what do I need" plan. Any failure just hides the card.
  const loadChase = async (acct, stale) => {
    try {
      const params = new URLSearchParams(window.location.search);
      const preview = params.get('preview') === '1';

      if (!CHAMPIONSHIP_LIVE && !preview) {
        const first = buildChampionships(SEASON_YEAR)[0];
        if (!stale()) setChase({ status: 'teaser', launchMs: first ? toMs(first.start) : null });
        return;
      }

      // Don't flash the skeleton again on a refresh (e.g. after saving the profile).
      setChase((prev) => (prev.status === 'idle' ? { status: 'loading' } : prev));

      // In preview the card runs on the CURRENT year so it uses today's real entries,
      // exactly like /2027-standings?preview=1.
      const year = preview ? (Number(params.get('year')) || new Date().getFullYear()) : SEASON_YEAR;
      const champs = buildChampionships(year);
      const tIndex = currentChampionshipIndex(champs);
      const champ = champs.find((t) => t.index === tIndex);
      if (!champ) { if (!stale()) setChase({ status: 'none' }); return; }

      // Only this tournament's entries (±2 days of padding for time zones): computeStandings
      // ignores anything outside the window anyway, so this keeps the download small.
      const fromIso = new Date(toMs(champ.start) - 2 * 86400000).toISOString();
      const toIso = new Date(toMs(champ.end) + 2 * 86400000).toISOString();
      const pageAll = async (label, build) => {
        let all = [];
        for (let i = 0, from = 0; i < 40; i++, from += 1000) {
          const res = await q(build().range(from, from + 999), label);
          if (res.error) throw new Error(`${label}: ${res.error.message}`);
          all = all.concat(res.data || []);
          if (!res.data || res.data.length < 1000) break;
        }
        return all;
      };
      const [leagueEntries, leagueClubs] = await Promise.all([
        pageAll('league entries', () => supabase.from('entries').select('*').gte('date', fromIso).lte('date', toIso).order('id', { ascending: true })),
        pageAll('league clubs', () => supabase.from('clubs').select('id,courseName,fullName,country,instagram').order('id', { ascending: true })),
      ]);
      if (stale()) return;

      // Same shape the standings page feeds computeStandings (safe columns only).
      const clubs = leagueClubs.map((c) => ({ id: c.id, name: c.courseName || c.fullName || '', country: c.country || '', instagram: c.instagram || '' }));
      const standingsByCat = {};
      CHAMPIONSHIP_CATEGORIES.forEach((c) => {
        standingsByCat[c.id] = computeStandings({ entries: leagueEntries, clubs, championships: champs, championshipIndex: tIndex, categoryId: c.id });
      });

      const result = buildChase({
        standingsByCat,
        categories: CHAMPIONSHIP_CATEGORIES,
        myOrgId: acct.id,
        champ,
        nextChamp: champs.find((t) => t.index === tIndex + 1) || null,
        now: Date.now(),
        pointsTable: POINTS_TABLE,
        pointsFloor: POINTS_FLOOR,
      });
      if (!stale()) setChase({ ...result, preview, previewYear: preview ? year : null });
    } catch (err) {
      console.warn('[dashboard] league card failed:', err);
      if (!stale()) setChase({ status: 'none' });
    }
  };

  const handleAvatarUploaded = (avatarUrl) => {
    const updated = { ...club, avatarUrl };
    setClub(updated);
    localStorage.setItem('rb_club', JSON.stringify(updated));
  };

  const handleSponsorLogoUploaded = (sponsorLogoUrl) => {
    const updated = { ...club, sponsorLogoUrl };
    setClub(updated);
    localStorage.setItem('rb_club', JSON.stringify(updated));
  };

  const handleProfileSave = async (form) => {
    let customSlug = club?.customSlug || null;
    const wantsSlug = club?.accountType === 'simulator' || club?.accountType === 'club';
    if (wantsSlug && form.customSlug && form.customSlug.trim()) {
      customSlug = nameToSlug(form.customSlug);
      if (!customSlug) return 'Please enter a valid URL — letters, numbers and hyphens only.';

      const { data: clash } = await supabase
        .from('clubs')
        .select('id')
        .eq('customSlug', customSlug)
        .neq('id', club.id)
        .maybeSingle();
      if (clash) return 'That URL is already taken — please choose another.';
    } else if (wantsSlug) {
      // Left blank — auto-generate instead of clearing it, so every account
      // always ends up with a working link. Club accounts base this on
      // courseName, matching the slug their public /clubs/[slug] page has
      // always used (and may already be indexed under) — using fullName
      // here instead would silently move an existing venue to a new URL.
      const nameForSlug = club?.accountType === 'club' ? (club?.courseName || form.fullName) : form.fullName;
      const base = nameToSlug(nameForSlug);
      if (!base) return 'Please enter a name so we can generate your URL.';

      let candidate = base;
      let suffix = 2;
      while (suffix <= 50) {
        const { data: clash } = await supabase
          .from('clubs')
          .select('id')
          .eq('customSlug', candidate)
          .neq('id', club.id)
          .maybeSingle();
        if (!clash) break;
        candidate = `${base}-${suffix}`;
        suffix += 1;
      }
      customSlug = candidate;
    }

    // Email changed — check nobody else already has it. Same read-only
    // pattern as the customSlug clash check above (still permitted via
    // the anon client's open select policy on clubs).
    const newEmail = (form.email || '').trim();
    if (newEmail && newEmail.toLowerCase() !== (club?.email || '').toLowerCase()) {
      const { data: emailClash } = await supabase
        .from('clubs')
        .select('id')
        .ilike('email', newEmail)
        .neq('id', club.id)
        .maybeSingle();
      if (emailClash) return 'That email is already registered to another account.';
    }

    // Routed through db.updateOrg (service-role API route) — the anon
    // client has no update permission on clubs anymore.
    const ok = await db.updateOrg(club.id, {
      fullName: form.fullName,
      email: newEmail || club.email,
      location: form.location,
      country: form.country ? form.country.toUpperCase() : null,
      position: form.position,
      gender: form.gender || null,
      dob: form.dob || null,
      instagram: form.instagram || null,
      tiktok: form.tiktok || null,
      twitter: form.twitter || null,
      youtube: form.youtube || null,
      ...(club?.accountType === 'club' && {
        facebook: form.facebook || null,
        website: form.website || null,
      }),
      ...(wantsSlug && { customSlug }),
      ...(club?.accountType !== 'simulator' && {
        sponsorName: form.sponsorName || null,
        sponsorLink: form.sponsorLink || null,
      }),
    });

    if (!ok) return 'Something went wrong saving your profile. Please try again.';

    const updated = { ...club, ...form, email: newEmail || club.email, customSlug };
    setClub(updated);
    localStorage.setItem('rb_club', JSON.stringify(updated));
    setShowModal(false);

    // Gender/DOB just changed, which affects primaryCategory and
    // weeklyData.category (the CompleteProfilePrompt-vs-leaderboard
    // decision) — recompute now rather than waiting for a page refresh.
    loadData(updated);
  };

  const handleClubDistancesSave = async (clubDistances) => {
    // Routed through db.updateOrg — see handleProfileSave note above.
    // Returns an error string on failure (same contract as handleProfileSave).
    const ok = await db.updateOrg(club.id, { clubDistances });
    if (!ok) return 'Something went wrong saving your distances. Please try again.';
    const updated = { ...club, clubDistances };
    setClub(updated);
    localStorage.setItem('rb_club', JSON.stringify(updated));
    return null;
  };

  const distances = entries.map((e) => Number(e.dist));
  const longest = distances[0] ?? null;
  const average = avg(distances);
  const totalDrives = entries.length;
  const lastDriveDate = entries.length > 0 ? entries.sort((a, b) => new Date(b.date) - new Date(a.date))[0].date : null;

  // Best entry's category for vs-average comparison
  const bestEntry = entries[0] || null;
  const entriesBest = bestDistByPlayer(entries);
  const bestCategory = bestEntry ? getCategory(bestEntry, entriesBest) : null;
  const globalCatAvg = bestCategory ? GLOBAL_AVGS[bestCategory] : null;

  // Rank percentile label
  const percentile = rank && totalClubs ? Math.round((rank / totalClubs) * 100) : null;
  const rankSub = percentile != null ? `Top ${percentile}% globally` : null;
  const countryPercentile = countryRank && countryTotal ? Math.round((countryRank / countryTotal) * 100) : null;
  const myVenuePercentile = myVenueRank && myVenueTotal ? Math.round((myVenueRank / myVenueTotal) * 100) : null;

  if (loading) {
    return (
      <RBLoader label="Loading your dashboard" />
    );
  }

  // Header facts for individual/simulator accounts: handicap comes from the
  // most recent drive (it's per-entry, not a profile field); age comes from
  // the profile dob, falling back to the most recent drive's age.
  const latestEntry = (entries || []).slice().sort((a, b) => new Date(b.date) - new Date(a.date))[0];
  const headerHcp = latestEntry && latestEntry.hcp !== null && latestEntry.hcp !== undefined && latestEntry.hcp !== '' ? Number(latestEntry.hcp) : null;
  const dobAge = club?.dob ? Math.floor((Date.now() - new Date(club.dob).getTime()) / (365.25 * 24 * 60 * 60 * 1000)) : null;
  const headerAge = dobAge !== null && !Number.isNaN(dobAge) && dobAge > 0 ? dobAge : (latestEntry && latestEntry.age ? Number(latestEntry.age) : null);
  const factChip = { background: BG3, border: `1px solid ${BDR}`, borderRadius: 20, padding: '2px 10px', fontSize: '0.72rem', color: MUT, fontWeight: 600, whiteSpace: 'nowrap' };

  return (
    <>
      <Head>
        <title>{(club?.accountType === 'club' ? club?.courseName : club?.fullName) || 'Dashboard'} — Ripping Bombs</title>
        {/* Home-screen shortcut: icon + label when saved from this page */}
        <link rel="manifest" href="/manifest.json" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <meta name="apple-mobile-web-app-title" content="RB Distances" />
        <meta name="theme-color" content="#FF0090" />
      </Head>

      {/* Mobile-only tightening of the header spacing. */}
      <style dangerouslySetInnerHTML={{ __html: `
        @media (max-width: 680px) {
          .db-header { gap: 0.6rem !important; padding-top: 0 !important; }
        }
      ` }} />

      <div style={{ maxWidth: 900, margin: '0 auto', padding: '2rem 1rem', color: TXT, display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

        {/* Header */}
        <div className="db-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'nowrap', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem', minWidth: 0, flex: 1 }}>
            <button
              type="button"
              onClick={() => setShowModal(true)}
              aria-label="Change profile photo"
              title="Change profile photo"
              style={{ position: 'relative', flexShrink: 0, background: 'none', border: 'none', padding: 0, margin: 0, cursor: 'pointer', lineHeight: 0, borderRadius: '50%' }}
            >
              <PlayerAvatar fullName={club?.fullName} avatarUrl={club?.avatarUrl} size={56} />
              <span aria-hidden="true" style={{ position: 'absolute', right: -3, bottom: -3, width: 22, height: 22, borderRadius: '50%', background: ORG, color: '#000', border: `2px solid ${BG2}`, display: 'flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box' }}>
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                  <circle cx="12" cy="13" r="4" />
                </svg>
              </span>
            </button>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: 4 }}>
                <h1 style={{ margin: 0, fontSize: 'clamp(1.4rem, 4vw, 2rem)', fontWeight: 800, letterSpacing: '-0.02em' }}>
                  {club?.accountType === 'club' ? (club?.courseName || 'My Dashboard') : (club?.fullName || 'My Dashboard')}
                </h1>
                {club?.country && (
                  <span title={club.country} style={{ display: 'inline-block', lineHeight: 0 }}>
                    {cloneElement(countryFlag(club.country), { style: { width: 20, height: 14, objectFit: 'cover', borderRadius: 2, display: 'block' } })}
                  </span>
                )}
                {club?.accountType !== 'club' && headerHcp !== null && !Number.isNaN(headerHcp) && (
                  <span style={factChip}>HCP {headerHcp}</span>
                )}
                {club?.accountType !== 'club' && headerAge !== null && !Number.isNaN(headerAge) && (
                  <span style={factChip}>Age {headerAge}</span>
                )}
                {club?.is_founding_member && <FoundingBadge />}
                {club?.badge === 'simulator' && (
                  <span style={{ background: 'rgba(139,92,246,0.15)', color: '#a78bfa', border: '1px solid rgba(139,92,246,0.3)', borderRadius: 20, padding: '2px 10px', fontSize: '0.68rem', fontWeight: 600 }}>Simulator</span>
                )}
              </div>
              <p style={{ margin: 0, color: MUT, fontSize: '0.85rem' }}>
                {(club?.accountType === 'club'
                  ? [club?.fullName, club?.position, club?.location]
                  : [club?.courseName, club?.position, club?.location]
                ).filter(Boolean).join(' · ')}
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8, flexShrink: 0 }}>
            <button onClick={() => setShowModal(true)} style={{ background: 'transparent', border: `1px solid ${BDR}`, color: TXT, padding: '0.5rem 1rem', borderRadius: 7, cursor: 'pointer', fontSize: '0.82rem' }}>Edit Profile</button>
            {club?.accountType === 'club' && (
              <a href="/venue-qr" style={{ background: 'transparent', border: '1px solid rgba(255,255,255,0.14)', color: ORG, padding: '0.5rem 1rem', borderRadius: 7, fontSize: '0.82rem', textDecoration: 'none', fontWeight: 700 }}>Get QR Poster</a>
            )}
          </div>
        </div>

        {loadWarning && (
          <div role="status" style={{ background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.35)', color: '#fca5a5', borderRadius: 8, padding: '0.7rem 1rem', fontSize: '0.82rem' }}>{loadWarning}</div>
        )}

        {club?.accountType === 'club' && <VenueQuickActions club={club} onSetLink={() => setShowModal(true)} />}

        {/* Event invites — individual/simulator accounts only */}
        {club?.accountType === 'simulator' && (
          <PlayerEventInvites orgId={club.id} />
        )}

        {/* Leaderboards this player runs, plus a way to start one — individual/simulator accounts only */}
        {club?.accountType === 'simulator' && (
          <MyLeaderboardsCard club={club} onManage={onImpersonate} />
        )}

        {/* League — individual/simulator accounts only. Live: where you stand and the
            nearest drive that moves you up. Before launch: what this week's rank would
            be worth. Sits above the all-time ranks because this is what changes weekly. */}
        {club?.accountType === 'simulator' && chase.status === 'loading' && <SeasonChaseSkeleton />}
        {club?.accountType === 'simulator' && ['ranked', 'final', 'unranked'].includes(chase.status) && (
          <SeasonChaseCard chase={chase} />
        )}
        {club?.accountType === 'simulator' && chase.status === 'teaser' && (
          <SeasonTeaserCard
            weeklyData={weeklyData}
            categoryLabel={weeklyData?.category ? getCategoryLabel(weeklyData.category) : null}
            launchMs={chase.launchMs}
          />
        )}

        {/* Global rank — standalone hero strip. Club accounts get the composite
            cross-category venue rank; individual/simulator accounts keep the
            single-best-drive rank, since that metric actually makes sense for
            one person. */}
        {club?.accountType === 'club' ? (
          <VenueRankStrip
            rank={venueRank}
            totalVenues={venueTotalRanked}
            scorePercentile={venueScorePercentile}
            categoriesCounted={venueCategoriesCounted}
          />
        ) : (
          <RankStrip
            rank={rank}
            totalClubs={totalClubs}
            percentile={percentile}
            category={bestCategory}
            countryRank={countryRank}
            countryTotal={countryTotal}
            countryPercentile={countryPercentile}
            countryCode={club?.country}
            myVenueRank={myVenueRank}
            myVenueTotal={myVenueTotal}
            myVenuePercentile={myVenuePercentile}
            myVenueName={myVenueName}
          />
        )}

        {/* Peer-group ranks — narrower, more attainable cuts (age band, handicap
            band) than the global/country/venue ranks above. Individual/simulator
            accounts only, same reasoning as the strip above. */}
        {club?.accountType !== 'club' && !!rank && (
          <Collapsible title="More rankings" hint="Age & handicap groups">
          <PeerGroupRankStrip
            show={!!rank}
            ageGroupRank={ageGroupRank}
            ageGroupTotal={ageGroupTotal}
            ageGroupLabel={ageGroupLabel}
            hcpGroupRank={hcpGroupRank}
            hcpGroupTotal={hcpGroupTotal}
            hcpGroupLabel={hcpGroupLabel}
          />
          </Collapsible>
        )}

        {/* Share profile link — individual/simulator accounts only, since that's
            the public page (/profile/[slug]) their followers should land on. */}
        {club?.accountType === 'simulator' && (
          <Collapsible title="Share your profile" hint="Link & social">
            <ShareProfileCard club={club} rank={rank} percentile={percentile} />
          </Collapsible>
        )}

        {/* Stat cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.85rem' }}>
          <StatCard label="Longest Drive" value={fmt(longest)} accent />
          <StatCard label="Average Drive" value={fmt(average)} />
          <StatCard label="Total Drives" value={totalDrives || '—'} />
          {globalAvgBest && <StatCard label="Global Avg Best" value={fmt(globalAvgBest)} />}
        </div>

        {/* vs global average bar(s) */}
        {longest && (globalCatAvg || globalAvgBest) && (
          <Collapsible title="How you compare" hint="vs the average">
            {globalCatAvg && (
              <VsAverageBar myBest={longest} globalAvg={globalCatAvg} label={getCategoryLabel(bestCategory)} />
            )}
            {globalAvgBest && globalAvgBest !== globalCatAvg && (
              <VsAverageBar myBest={longest} globalAvg={globalAvgBest} label="All Clubs on Platform" />
            )}
          </Collapsible>
        )}

        {/* Weekly leaderboard — club/venue accounts see every category, horizontal-scrolling,
            matching the homepage's widget. Individual accounts keep the single-category view.
            If we can't determine a category at all (no submissions, no profile gender/dob —
            most common right after a Google sign-up), prompt to complete the profile instead
            of showing an ambiguous all-categories view. */}
        {weeklyData && (
        <Collapsible title="This week" hint="Weekly leaderboard" defaultOpen={club?.accountType === 'club' || !weeklyData?.category}>
        {club?.accountType === 'club' && weeklyData ? (
          <WeeklyCategoryScroll categories={weeklyCategoryLeaders} weekStart={weeklyData.weekStart} weekEnd={weeklyData.weekEnd} />
        ) : club?.accountType === 'simulator' && weeklyData && !weeklyData.category ? (
          <CompleteProfilePrompt onEditClick={() => setShowModal(true)} />
        ) : (
          weeklyData && <WeeklyLeaderboard weeklyData={weeklyData} />
        )}
        </Collapsible>
        )}

        {/* Player breakdown (club accounts with multiple players) */}
        {club?.accountType === 'club' && entries.length > 0 && (
          <Collapsible title="Players" hint={`${entries.length} drives`}>
            <PlayerBreakdown entries={entries} />
          </Collapsible>
        )}

        {/* Drive history */}
        <Collapsible title="Drive history" hint={totalDrives ? `${totalDrives} drives` : undefined} defaultOpen={!totalDrives}>
        <DriveHistory
          entries={
            club?.accountType === 'simulator' && primaryCategory
              ? entries.filter((e) => getCategory(e, entriesBest) === primaryCategory)
              : entries
          }
          lastDriveDate={lastDriveDate}
          isClub={club?.accountType === 'club'}
        />
        </Collapsible>

        {/* Club distances — individual/simulator accounts only */}
        {club?.accountType === 'simulator' && (
          <Collapsible title="Club distances" hint="Your yardages">
            <ClubDistancesCard club={club} onSave={handleClubDistancesSave} />
          </Collapsible>
        )}

        {/* Custom Events & Competitions — club accounts only. */}
        {club?.accountType === 'club' && (
          <Collapsible title="Events & competitions">
            <VenueEventsSection venueId={club.id} initialEvents={venueEvents} isPaid={true} />
          </Collapsible>
        )}

        {/* Embeddable leaderboard badge — club accounts only. A real backlink
            to the venue's own leaderboard page, plus live content (current
            top drive) that gives the venue a reason to actually add it. */}
        {club?.accountType === 'club' && (
          <Collapsible title="Embeddable badge" hint="For your website">
            <VenueBadgeCard club={club} />
          </Collapsible>
        )}

        {/* TV Display & Sponsors — club accounts only */}
        {club?.accountType === 'club' && (
          <Collapsible title="TV display & sponsors">
            <TvDisplayPromo club={club} onManageClick={() => setShowModal(true)} />
          </Collapsible>
        )}

        {/* Danger Zone */}
        <Collapsible title="Account settings" hint="Delete account">
        <div style={{ border: '1px solid rgba(239,68,68,0.25)', borderRadius: 10, padding: '1.25rem 1.5rem' }}>
          <h2 style={{ margin: '0 0 6px', fontSize: '0.9rem', fontWeight: 700, color: '#f87171' }}>Danger Zone</h2>
          <p style={{ margin: '0 0 14px', fontSize: '0.82rem', color: MUT, lineHeight: 1.6 }}>
            Permanently delete your account and all associated data.
            {club?.accountType === 'simulator' && ' Your public profile page will also be removed.'}{' '}
            This cannot be undone.
          </p>
          <button
            onClick={() => setShowDeleteModal(true)}
            style={{ background: 'transparent', border: '1px solid rgba(239,68,68,0.5)', color: '#f87171', fontWeight: 600, padding: '0.5rem 1.1rem', borderRadius: 6, cursor: 'pointer', fontSize: '0.82rem' }}>
            Delete Account
          </button>
        </div>
        </Collapsible>

      </div>

      {showModal && (
        <ProfileModal club={club} onSave={handleProfileSave} onClose={() => setShowModal(false)} onAvatarUploaded={handleAvatarUploaded} onSponsorLogoUploaded={handleSponsorLogoUploaded} />
      )}
      {showDeleteModal && (
        <DeleteModal club={club} onClose={() => setShowDeleteModal(false)} />
      )}
    </>
  );
}

// pages/k/[slug].jsx
// Public page for a knockout event. Loads /api/knockout/event and refreshes it every 15 seconds
// while the tab is visible (every 60 seconds once the event is complete).
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import Head from 'next/head';
import { TXT, MUT, DISP, SANS } from '../../lib/constants';
import KnockoutEventView from '../../components/KnockoutEventView';
import VenueBanner, { useVenueBrand } from '../../components/VenueBanner';

const POLL_MS = 15000;
const POLL_DONE_MS = 60000;

const sig = (m) => `${m.status}|${m.winner}|${m.score_a}|${m.score_b}|${m.player_a}|${m.player_b}`;

function useNarrow(px = 760) {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(max-width:${px}px)`);
    const update = () => setNarrow(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [px]);
  return narrow;
}

export default function KnockoutEventPage() {
  const router = useRouter();
  const { slug } = router.query;
  const narrow = useNarrow();
  const [data, setData] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [changed, setChanged] = useState({});
  const prev = useRef(null);
  // Which venue account owns this event. The field name is a best guess across the
  // usual candidates; the API can also send venue brand straight through as `brand`.
  const ev0 = data?.event || {};
  const brandOrgId = ev0.org_id || ev0.club_id || ev0.venue_id || ev0.organizer_id || ev0.orgId || null;
  const fetchedBrand = useVenueBrand(data?.brand ? null : brandOrgId);
  const brand = data?.brand || fetchedBrand;

  const load = useCallback(async () => {
    if (!slug) return;
    try {
      const res = await fetch(`/api/knockout/event?slug=${encodeURIComponent(slug)}`);
      if (res.status === 404) { setNotFound(true); return; }
      if (!res.ok) return;
      const next = await res.json();
      if (prev.current) {
        const before = new Map(prev.current.matches.map((m) => [`${m.category_id}|${m.key}`, sig(m)]));
        const flash = {};
        next.matches.forEach((m) => { const k = `${m.category_id}|${m.key}`; if (before.has(k) && before.get(k) !== sig(m)) flash[k] = true; });
        if (Object.keys(flash).length) {
          setChanged(flash);
          setTimeout(() => setChanged({}), 3000);
        }
      }
      prev.current = next;
      setData(next);
    } catch {
      // keep showing what we have; the next refresh will try again
    }
  }, [slug]);

  useEffect(() => { load(); }, [load]);

  const done = data?.event?.status === 'complete';
  useEffect(() => {
    if (!slug) return undefined;
    const id = setInterval(() => { if (document.visibilityState === 'visible') load(); }, done ? POLL_DONE_MS : POLL_MS);
    return () => clearInterval(id);
  }, [slug, done, load]);

  if (notFound) {
    return (
      <div style={{ padding: '80px 18px', textAlign: 'center' }}>
        <h1 style={{ fontFamily: DISP, fontSize: 26, color: TXT, marginBottom: 10, fontWeight: 400 }}>Event Not Found</h1>
        <div style={{ fontFamily: SANS, fontSize: 13, color: MUT }}>This event link may have expired or been removed.</div>
      </div>
    );
  }
  if (!data) return null;

  const { event, tournament } = data;
  return (
    <>
      <Head>
        {/\(demo\)/i.test(event.name) && <meta name="robots" content="noindex" />}
        <title>{`${event.name} | Ripping Bombs`}</title>
        <meta name="description" content={`${event.name}${tournament ? ` (${tournament.name})` : ''}: players, pools and bracket.`} />
      </Head>
      {brand && (
        <div style={{ maxWidth: 1100, margin: '0 auto', padding: '18px 18px 0', boxSizing: 'border-box' }}>
          <VenueBanner brand={brand} name={event.location_name} style={{ marginBottom: 0 }} />
        </div>
      )}
      <KnockoutEventView data={data} narrow={narrow} changed={changed} />
    </>
  );
}

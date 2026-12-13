// components/RelatedPages.jsx
//
// Drop this near the bottom of any SEO content page to auto-generate
// 3-4 links to other pages in the same category, pulled from the
// registry in lib/seoPages.js. No manual link-listing, no codemod —
// add a page to the registry once and it starts linking automatically.
//
// Usage in a page, e.g. pages/sim-distance-real-or-fake.jsx:
//
//   import RelatedPages from '../components/RelatedPages';
//   ...
//   <RelatedPages currentSlug="sim-distance-real-or-fake" />

import { getRelatedPages, categoryLabels } from '../lib/seoPages';
import { ORG, TXT, MUT, BG2, BDR, SANS, R_CARD } from '../lib/constants';

export default function RelatedPages({ currentSlug, limit = 4 }) {
  const related = getRelatedPages(currentSlug, limit);
  if (related.length === 0) return null;

  const categoryLabel = categoryLabels[related[0].category] || 'Related';

  return (
    <div style={{ background: BG2, border: `1px solid ${BDR}`, borderRadius: R_CARD + 4, padding: '28px 28px 24px', margin: '48px 0 0' }}>
      <h2 style={{ fontFamily: SANS, margin: '0 0 16px', fontSize: 20, fontWeight: 700, letterSpacing: -0.3, color: TXT }}>
        More on {categoryLabel}
      </h2>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {related.map((page, i) => (
          <a
            key={page.slug}
            href={`/${page.slug}`}
            style={{ fontFamily: SANS, color: TXT, fontSize: 15, fontWeight: 600, textDecoration: 'none', padding: '12px 0', borderTop: i === 0 ? 'none' : `1px solid ${BDR}` }}
            onMouseEnter={(e) => (e.currentTarget.style.color = ORG)}
            onMouseLeave={(e) => (e.currentTarget.style.color = TXT)}
          >
            {page.title}
          </a>
        ))}
      </div>
      <a href="/resources" style={{ display: 'inline-block', marginTop: 16, fontFamily: SANS, fontSize: 14, fontWeight: 600, color: ORG, textDecoration: 'none' }}>
        Browse all guides and leaderboards
      </a>
    </div>
  );
}

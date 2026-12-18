import Link from "next/link";
import { ORG, TXT, MUT, DIM, BDR, BG2, SANS, R_CARD, SECTION_TOP, H2, LEAD, btnPrimary, panel } from "../lib/constants";
import { SeoPage } from "../components/SeoPageLayout";

/**
 * HOW-IT-WORKS / "FIND YOUR GLOBAL RANK" PAGE
 * Drop into: pages/how-it-works.jsx
 *
 * Styled to match pages/index.jsx: same shared tokens from lib/constants
 * (H2, LEAD, panel, btnPrimary, R_CARD, SECTION_TOP), SANS throughout (no
 * DISP / uppercase headings), the dot + pill "badge" motif, stats-style
 * numbers, and the two-column "feature row" layout.
 *
 * Assets referenced below — drop these into /public/how-it-works/:
 *   /public/how-it-works/rip-drive.mp4          (5s, muted, no audio track)
 *   /public/how-it-works/rip-drive-poster.jpg   (poster frame for the video)
 *   /public/how-it-works/best-shot.jpg          (simulator "Best Shot" screen)
 *
 * Note: SeoPage already wraps children in a div with
 * padding:'48px 18px 80px', maxWidth:1000, margin:'0 auto' — so nothing in
 * here uses WRAP (it would double-wrap); sections just fill that container.
 */

// Static example numbers for the rank panel — illustrative only, not live data.
const exampleRank = {
  global: { rank: 482, total: 6140, percentile: 8, chip: "Men (Open)" },
  country: { rank: 34, total: 812, percentile: 4, code: "us" },
  age: { rank: 19, total: 940, percentile: 2, chip: "Age 25–34" },
};

// Dot + label, same pattern as the "Live now" / hero badge on the index page.
function Eyebrow({ children }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, fontFamily: SANS, fontSize: 13, fontWeight: 600, color: MUT, marginBottom: 12 }}>
      <span style={{ width: 8, height: 8, borderRadius: "50%", background: ORG }} />
      {children}
    </div>
  );
}

// Styled like the index stats ticker: big tabular number, small muted label.
function RankColumn({ label, rank, total, percentile, chip, highlight }) {
  return (
    <div style={{ textAlign: "center" }}>
      <div style={{ fontFamily: SANS, fontSize: 14, color: MUT, marginBottom: 8 }}>{label}</div>
      <div style={{ fontFamily: SANS, fontSize: "clamp(40px,6vw,56px)", fontWeight: 700, color: TXT, letterSpacing: -1.5, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>
        #{rank}
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
        <span style={{ fontFamily: SANS, fontSize: 13, fontWeight: 600, color: TXT, border: `1px solid ${highlight ? ORG : BDR}`, borderRadius: 999, padding: "6px 12px" }}>
          Top {percentile}%
        </span>
        <span style={{ fontFamily: SANS, fontSize: 13, color: MUT, fontVariantNumeric: "tabular-nums" }}>of {total.toLocaleString()}</span>
      </div>
      {chip && (
        <div style={{ display: "flex", justifyContent: "center", marginTop: 10, fontFamily: SANS, fontSize: 13, color: DIM }}>{chip}</div>
      )}
    </div>
  );
}

function ExampleRankStrip() {
  return (
    <div>
      <div style={{ fontFamily: SANS, fontSize: 13, color: DIM, marginBottom: 12 }}>Example — this is what your profile shows</div>
      <div
        style={{
          ...panel,
          padding: "clamp(24px,4vw,40px) clamp(20px,4vw,40px)",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))",
          gap: "32px 24px",
        }}
      >
        <RankColumn highlight label="Global rank" rank={exampleRank.global.rank} total={exampleRank.global.total} percentile={exampleRank.global.percentile} chip={exampleRank.global.chip} />
        <RankColumn
          label="Country rank"
          rank={exampleRank.country.rank}
          total={exampleRank.country.total}
          percentile={exampleRank.country.percentile}
          chip={
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <img src={`https://flagcdn.com/w40/${exampleRank.country.code}.png`} alt="" style={{ width: 18, height: 13, objectFit: "cover", borderRadius: 2 }} />
              {exampleRank.country.code.toUpperCase()}
            </span>
          }
        />
        <RankColumn label="Age group rank" rank={exampleRank.age.rank} total={exampleRank.age.total} percentile={exampleRank.age.percentile} chip={exampleRank.age.chip} />
      </div>
    </div>
  );
}

function MediaFrame({ src, poster, isVideo, alt }) {
  return (
    <div style={{ width: "100%", maxWidth: 260, display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
      <div style={{ width: "100%", aspectRatio: "9 / 16", background: BG2, border: `1px solid ${BDR}`, borderRadius: R_CARD + 4, overflow: "hidden" }}>
        {isVideo ? (
          <video src={src} poster={poster} autoPlay muted loop playsInline style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
        ) : (
          <img src={src} alt={alt} loading="lazy" decoding="async" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
        )}
      </div>
      <a href="https://www.instagram.com/mattybombs" target="_blank" rel="noopener noreferrer" style={{ fontFamily: SANS, fontSize: 12, color: DIM, textDecoration: "none" }}>
        {isVideo ? "Footage" : "Photo"}: @Mattybombs
      </a>
    </div>
  );
}

export default function HowItWorks() {
  return (
    <SeoPage
      title="How It Works — Find Your Global Rank | Ripping Bombs"
      description="Three steps to see how your longest drive stacks up against golfers worldwide. Rip your shot, upload it, and get ranked instantly."
    >
      <div className="rb-hiw">
        {/* HERO / STEP 1 — video sits here so it's visible above the fold */}
        <div className="rb-feat-row">
          <div style={{ minWidth: 0 }}>
            <div
              style={{ display: "inline-flex", alignItems: "center", gap: 8, fontFamily: SANS, fontSize: 13, fontWeight: 600, color: "#fff", background: "rgba(255,255,255,0.12)", borderRadius: 999, padding: "6px 14px", marginBottom: 18 }}
            >
              <span style={{ width: 8, height: 8, borderRadius: "50%", background: ORG }} />
              How it works
            </div>
            <h1 style={{ fontFamily: SANS, fontSize: "clamp(36px,6vw,64px)", fontWeight: 800, color: "#fff", lineHeight: 1.02, letterSpacing: -2, margin: "0 0 16px" }}>
              Rip a drive. Upload it. Get your global rank.
            </h1>
            <p style={{ ...LEAD, maxWidth: 480, margin: 0 }}>
              Three steps, about a minute total. Swing at any partner simulator, snap the result screen, and see exactly where you stand against golfers worldwide.
            </p>
          </div>
          <div className="rb-feat-visual">
            <MediaFrame src="/how-it-works/rip-drive.mp4" poster="/how-it-works/rip-drive-poster.jpg" isVideo />
          </div>
        </div>

        {/* STEP 2 */}
        <div className="rb-feat-row rev" style={{ padding: `${SECTION_TOP} 0 0` }}>
          <div style={{ minWidth: 0 }}>
            <Eyebrow>Step 2 · 15 seconds, tops</Eyebrow>
            <h2 style={H2}>Snap it. Upload it.</h2>
            <p style={LEAD}>
              When the sim flags your best shot, photograph the screen and upload it to Ripping Bombs. That's the whole step — we take it from there.
            </p>
          </div>
          <div className="rb-feat-visual">
            <MediaFrame src="/how-it-works/best-shot.jpg" alt="Simulator screen showing a Best Shot result with distance stats" />
          </div>
        </div>

        {/* STEP 3 */}
        <div style={{ padding: `${SECTION_TOP} 0 0` }}>
          <Eyebrow>Step 3 · Instant result</Eyebrow>
          <h2 style={H2}>Get ranked.</h2>
          <p style={{ ...LEAD, maxWidth: 560, margin: "0 0 28px" }}>
            We verify the shot and slot it onto the leaderboard — global, country, and age group. This is exactly what shows up on your profile.
          </p>
          <ExampleRankStrip />
        </div>

        {/* CTA */}
        <div style={{ padding: `${SECTION_TOP} 0 0` }}>
          <div style={{ ...panel, textAlign: "center", padding: "clamp(40px,7vw,72px) 24px" }}>
            <h2 style={{ ...H2, fontSize: "clamp(28px,5vw,44px)" }}>Ready to find out where you stand?</h2>
            <p style={{ ...LEAD, margin: "12px auto 28px" }}>Register now and get your best drive on the board.</p>
            <Link href="/register" style={{ ...btnPrimary, display: "inline-block", textDecoration: "none" }}>
              Register free
            </Link>
          </div>
        </div>
      </div>

      <style jsx>{`
        .rb-feat-row { display: grid; grid-template-columns: minmax(0,1fr) minmax(0,1.1fr); gap: clamp(32px,6vw,80px); align-items: center; }
        .rb-feat-row.rev .rb-feat-visual { order: -1; }
        .rb-feat-visual { display: flex; justify-content: center; }
        .rb-hiw :global(a:focus-visible) { outline: 2px solid #fff; outline-offset: 2px; }
        @media (max-width: 820px) {
          .rb-feat-row { grid-template-columns: minmax(0,1fr); }
          .rb-feat-row.rev .rb-feat-visual { order: 0; }
        }
        @media (prefers-reduced-motion: reduce) {
          .rb-hiw :global(*) { animation: none !important; transition: none !important; }
        }
      `}</style>
    </SeoPage>
  );
}

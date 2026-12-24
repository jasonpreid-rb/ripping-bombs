// Renders a category label as JSX, swapping the words "Bomb Squad" for the logo.
// Anything else in the label ("400+", "300+") stays as normal text, so
// "Bomb Squad 400+" becomes [logo] 400+.
//
// Sizing: the logo is 841.89:158.584 (about 5.31:1) and its letters fill almost
// the whole artwork. Width is set explicitly so nothing shifts while the image
// loads. Change H to make the logo bigger or smaller.
//
// Use for JSX only. Native <option>, <title>, aria-label and SEO strings
// can't render images, so keep using the plain text label there.
//
// Props:
//   text  the label string, e.g. 'Bomb Squad 400+' (non-strings pass through untouched)
//   dark  render the (pink and white) logo in black, for use on light/orange backgrounds
const RATIO = 841.89 / 158.584;
const H = 1.1; // em
// Drop the image slightly so the letters sit centred on the surrounding text.
const LIFT = 0.18; // em
const OVERHANG = Math.max(0, H - LIFT - 0.93);
const UNDERHANG = Math.max(0, LIFT - 0.24);

export default function BombSquadLabel({ text, dark = false }) {
  if (typeof text !== 'string') return text == null ? null : text;
  const parts = text.split(/(bomb squad)/i);
  return (
    <span>
      {parts.map((p, i) =>
        /^bomb squad$/i.test(p) ? (
          <img
            key={i}
            src="/BombSquad-v3.svg"
            alt="Bomb Squad"
            style={{
              height: `${H}em`,
              width: `${(H * RATIO).toFixed(2)}em`,
              display: 'inline-block',
              verticalAlign: `${(-LIFT).toFixed(3)}em`,
              marginTop: `${(-OVERHANG).toFixed(3)}em`,
              marginBottom: `${(-UNDERHANG).toFixed(3)}em`,
              filter: dark ? 'brightness(0)' : 'none',
            }}
          />
        ) : (
          p
        )
      )}
    </span>
  );
}

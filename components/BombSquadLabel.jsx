// Renders a category label as JSX, swapping the words "Bomb Squad" for the logo.
// Anything else in the label ("400+", "300+") stays as normal text, so
// "Bomb Squad 400+" becomes [logo] 400+.
//
// Sizing: the logo is 986:168 (about 5.87:1). At 0.9em tall its lettering matched the
// cap-height of the surrounding text; H below is set to 1.8x that. Width is set
// explicitly so nothing shifts while the image loads.
//
// Use for JSX only. Native <option>, <title>, aria-label and SEO strings
// can't render images, so keep using the plain text label there.
//
// Props:
//   text  the label string, e.g. 'Bomb Squad 400+' (non-strings pass through untouched)
//   dark  render the (white) logo in black, for use on light/orange backgrounds
const RATIO = 986.1 / 168;
const H = 1.62; // em (0.9 x 1.8)
// The lettering sits ~25% above the bottom of the artwork, so drop the image by that
// amount to put the letters on the text baseline. The extra height above the line is
// pulled back with a negative top margin so the bigger logo doesn't push rows down.
const LIFT = 0.25 * H; // letter bottoms are ~75% down the artwork; the rest is brush streaks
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
            src="/bomb-squad.svg"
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

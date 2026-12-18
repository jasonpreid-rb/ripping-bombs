// Renders a category label as JSX, swapping the words "Bomb Squad" for the logo.
// Anything else in the label ("400+", "300+") stays as normal text, so
// "Bomb Squad 400+" becomes [logo] 400+.
//
// Sizing: the logo is 986:168 (about 5.87:1). At 0.9em tall its lettering matches the
// cap-height of the surrounding bold text and it ends up roughly as wide as the
// words it replaces, so layouts keep their current footprint. The width is set
// explicitly so nothing shifts while the image loads.
//
// Use for JSX only. Native <option>, <title>, aria-label and SEO strings
// can't render images, so keep using the plain text label there.
//
// Props:
//   text  the label string, e.g. 'Bomb Squad 400+' (non-strings pass through untouched)
//   dark  render the (white) logo in black, for use on light/orange backgrounds
const RATIO = 986.1 / 168;
const H = 0.9; // em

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
              verticalAlign: '-0.07em',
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

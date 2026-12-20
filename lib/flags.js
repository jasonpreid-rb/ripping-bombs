// Turns the country stored on a player's account into a flag-image code.
// Accepts a 2-letter ISO code ("nz") or a country name ("New Zealand").
// Returns null when it can't tell, in which case the card simply has no flag.

const NAMES = {
  'new zealand': 'nz', 'australia': 'au', 'united states': 'us', 'united states of america': 'us', 'usa': 'us', 'america': 'us',
  'canada': 'ca', 'united kingdom': 'gb', 'uk': 'gb', 'great britain': 'gb', 'england': 'gb-eng', 'scotland': 'gb-sct',
  'wales': 'gb-wls', 'northern ireland': 'gb-nir', 'ireland': 'ie', 'republic of ireland': 'ie', 'germany': 'de', 'deutschland': 'de',
  'france': 'fr', 'spain': 'es', 'italy': 'it', 'portugal': 'pt', 'netherlands': 'nl', 'holland': 'nl', 'belgium': 'be',
  'switzerland': 'ch', 'austria': 'at', 'sweden': 'se', 'norway': 'no', 'denmark': 'dk', 'finland': 'fi', 'iceland': 'is',
  'poland': 'pl', 'czech republic': 'cz', 'czechia': 'cz', 'slovakia': 'sk', 'hungary': 'hu', 'romania': 'ro', 'bulgaria': 'bg',
  'greece': 'gr', 'turkey': 'tr', 'türkiye': 'tr', 'croatia': 'hr', 'slovenia': 'si', 'serbia': 'rs', 'ukraine': 'ua', 'russia': 'ru',
  'luxembourg': 'lu', 'estonia': 'ee', 'latvia': 'lv', 'lithuania': 'lt', 'malta': 'mt', 'cyprus': 'cy',
  'south africa': 'za', 'zimbabwe': 'zw', 'kenya': 'ke', 'nigeria': 'ng', 'egypt': 'eg', 'morocco': 'ma',
  'uae': 'ae', 'united arab emirates': 'ae', 'saudi arabia': 'sa', 'qatar': 'qa', 'israel': 'il',
  'india': 'in', 'pakistan': 'pk', 'sri lanka': 'lk', 'thailand': 'th', 'vietnam': 'vn', 'malaysia': 'my', 'singapore': 'sg',
  'indonesia': 'id', 'philippines': 'ph', 'china': 'cn', 'hong kong': 'hk', 'taiwan': 'tw', 'japan': 'jp',
  'south korea': 'kr', 'korea': 'kr', 'mexico': 'mx', 'brazil': 'br', 'argentina': 'ar', 'chile': 'cl', 'colombia': 'co',
  'peru': 'pe', 'uruguay': 'uy', 'fiji': 'fj',
};

export function countryToCode(value) {
  if (!value) return null;
  const v = String(value).trim();
  if (/^[a-z]{2}$/i.test(v)) return v.toLowerCase();
  const key = v.toLowerCase().replace(/\./g, '').replace(/^the /, '');
  return NAMES[key] || null;
}

// Flag image used on the share card. Loaded with CORS so the canvas stays
// exportable; if it fails to load the card is drawn without a flag.
export function flagUrl(code) {
  return code ? `https://flagcdn.com/w320/${String(code).toLowerCase()}.png` : null;
}

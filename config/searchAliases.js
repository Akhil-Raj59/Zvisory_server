// Central keyword alias and synonym mapping used by all search paths.
// Keys and values are normalized with normalizeText() before matching.

export const CITY_ALIASES = {
  gurgaon: 'Gurugram',
  gurgoan: 'Gurugram',
  gurugrm: 'Gurugram',
  gurugam: 'Gurugram',
  gurugram: 'Gurugram',
  hyd: 'Hyderabad',
  hydrabad: 'Hyderabad',
  hydreabad: 'Hyderabad',
  hyderabad: 'Hyderabad',
  bangalore: 'Bengaluru',
  banglore: 'Bengaluru',
  blr: 'Bengaluru',
  bengaluru: 'Bengaluru',
  bombay: 'Mumbai',
  mumbai: 'Mumbai',
  noida: 'Noida',
  delhi: 'Delhi',
  'new delhi': 'Delhi',
  pune: 'Pune',
  chennai: 'Chennai',
  kolkata: 'Kolkata',
  ahmedabad: 'Ahmedabad',
  jaipur: 'Jaipur',
};

// Extra keyword alternatives for common property words.
export const SYNONYMS = {
  flat: ['apartments', 'apartment', 'flats'],
  flats: ['apartments', 'apartment', 'flat'],
  apartment: ['apartments'],
  apartments: ['apartments', 'apartment'],
  highrise: ['high rise', 'apartments'],
  'high rise': ['high rise', 'highrise', 'apartments'],
  lowrise: ['low rise'],
  'low rise': ['low rise', 'lowrise'],
  plot: ['plots', 'plot'],
  plots: ['plots', 'plot'],
  villa: ['villas', 'villa'],
  villas: ['villas', 'villa'],
  commercial: ['commercial'],
  penthouse: ['penthouse', 'penthouses'],
};

// Words that do not add meaning to a property search query.
export const QUERY_STOPWORDS = new Set([
  'in',
  'at',
  'near',
  'for',
  'of',
  'the',
  'a',
  'an',
  'and',
  'or',
  'to',
  'with',
  'project',
  'projects',
  'property',
  'properties',
  'bhk',
]);

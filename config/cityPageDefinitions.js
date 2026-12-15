// Shared City Page definitions. Status, property type and budget values must
// match the supported Home Hero / Search Page filter contract.
export const STATUS_FILTERS = [
  { key: 'pre-launch', label: 'Pre Launch', aliases: ['pre launch'] },
  { key: 'new-launch', label: 'New Launch', aliases: ['new launch'] },
  { key: 'under-construction', label: 'Under Construction', aliases: ['under construction'] },
  {
    // The Search Page applies one "ready" filter to every ready variant, so the
    // city page groups them the same way and avoids duplicate, misleading cards.
    key: 'ready-to-move-in-new',
    label: 'Ready to move in (New)',
    aliases: ['ready to move in new', 'ready to move in', 'ready to move', 'ready to move in re sale', 're sale', 'resale'],
  },
];

export const PROPERTY_TYPE_FILTERS = [
  { key: 'high-rise', label: 'High Rise', aliases: ['high rise', 'highrise'] },
  { key: 'low-rise', label: 'Low Rise', aliases: ['low rise', 'lowrise'] },
  { key: 'plots', label: 'Plots', aliases: ['plots', 'plot'] },
  { key: 'commercial', label: 'Commercial', aliases: ['commercial'] },
];

// Default price bands reuse the Search Page budget labels. Bounds are in rupees.
// Lower bound is inclusive and upper bound is exclusive so no project is
// counted twice.
export const DEFAULT_PRICE_RANGES = [
  { label: 'Under 1 Cr', min: 0, max: 10000000 },
  { label: '1 – 2 Cr', min: 10000000, max: 20000000 },
  { label: '2 – 3 Cr', min: 20000000, max: 30000000 },
  { label: '3 – 5 Cr', min: 30000000, max: 50000000 },
  { label: '5 Cr +', min: 50000000, max: null },
];

// Values accepted by the existing Home Hero / Search Page filters.
export const SEARCH_STATUS_OPTIONS = [
  'Pre Launch',
  'New Launch',
  'Under Construction',
  'Ready to move in (New)',
  'Ready to move in (Re Sale)',
];

export const SEARCH_PROPERTY_TYPES = ['High Rise', 'Low Rise', 'Plots', 'Commercial'];

export const SEARCH_BUDGET_OPTIONS = [
  'Under 1 Cr',
  '1 – 2 Cr',
  '2 – 3 Cr',
  '3 – 5 Cr',
  '5 Cr +',
];

export const SEARCH_UNIT_CONFIG_OPTIONS = ['1 BHK', '2 BHK', '3 BHK', '4 BHK', '4+ BHK'];

export const SEARCH_FILTER_KEYS = [
  'city',
  'q',
  'status',
  'propertyType',
  'budget',
  'developer',
  'unitConfig',
  'category',
  'minPrice',
  'maxPrice',
];

// Data guard: a micromarket that is another city name is a dirty record (for
// example a Hyderabad project saved with microMarket "Chennai"). Such values
// are never shown as a locality card.
export const OTHER_CITY_NAMES = [
  'Chennai',
  'Delhi',
  'New Delhi',
  'Mumbai',
  'Pune',
  'Noida',
  'Kolkata',
  'Ahmedabad',
  'Jaipur',
  'Kochi',
  'Chandigarh',
  'Lucknow',
  'Indore',
];

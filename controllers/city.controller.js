import City from '../models/city.model.js';
import Project from '../models/project.model.js';
import Developer from '../models/developer.model.js';
import asyncHandler from '../middleware/asyncHandler.middleware.js';
import AppError from '../utils/appError.js';

// ---------------------------------------------------------------------------
// City Page aggregation helpers
// ---------------------------------------------------------------------------

const CITY_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/i;

// Only the project fields the city page cards need. Keeps the payload small.
const PROJECT_CARD_FIELDS = [
  'title',
  'slug',
  'developer',
  'city',
  'microMarket',
  'location',
  'categories',
  'propertyType',
  'startingPrice',
  'priceNumeric',
  'priceMaxNumeric',
  'unitConfigurations',
  'unitSizes',
  'landArea',
  'totalUnits',
  'elevation',
  'launchStatus',
  'possessionText',
  'possessionDate',
  'paymentPlan',
  'reraNumber',
  'reraUrl',
  'cardBanner',
  'bannerUrl',
  'shortDescription',
  'featured',
  'status',
  'seo',
].join(' ');

// Price bands reuse the Search Page budget labels (see getProjectFilters and the
// public search filter parsing in project.controllers.js). Bands are contiguous
// and non-overlapping (lower bound inclusive, upper bound exclusive) so a project
// is counted exactly once.
const PRICE_RANGES = [
  { label: 'Under 1 Cr', min: 1, max: 10000000 },
  { label: '1 – 2 Cr', min: 10000000, max: 20000000 },
  { label: '2 – 3 Cr', min: 20000000, max: 30000000 },
  { label: '3 – 5 Cr', min: 30000000, max: 50000000 },
  { label: '5 Cr +', min: 50000000, max: null },
];

// Only the categories the Home Hero / Search Page actually offer (see
// HomeHero.tsx and SearchPage.tsx). Dirty database values are never shown.
const STATUS_FILTERS = [
  { label: 'Pre Launch', aliases: ['pre launch'] },
  { label: 'New Launch', aliases: ['new launch'] },
  { label: 'Under Construction', aliases: ['under construction'] },
  {
    // The Search Page applies one "ready" filter to every ready variant, so the
    // city page groups them the same way and avoids duplicate, misleading cards.
    label: 'Ready to move in (New)',
    aliases: ['ready to move in new', 'ready to move in', 'ready to move', 'ready to move in re sale', 're sale', 'resale'],
  },
];

const PROPERTY_TYPE_FILTERS = [
  { label: 'High Rise', aliases: ['high rise', 'highrise'] },
  { label: 'Low Rise', aliases: ['low rise', 'lowrise'] },
  { label: 'Plots', aliases: ['plots', 'plot'] },
  { label: 'Commercial', aliases: ['commercial'] },
];

// Data guard: a micromarket that is another city name is a dirty record (for
// example a Hyderabad project saved with microMarket "Chennai"). Such values
// are never shown as a locality card.
const OTHER_CITY_NAMES = [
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

function escapeRegex(value = '') {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeKey(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Keep only supported filter categories and sum the database groups that map
 * to the same category. Unknown / dirty values are dropped.
 */
function mapSupportedGroups(groups, filters) {
  const labelByKey = new Map();
  filters.forEach((filter) => {
    [filter.label, ...filter.aliases].forEach((alias) => labelByKey.set(normalizeKey(alias), filter.label));
  });

  const totals = new Map();
  groups.forEach((group) => {
    const label = labelByKey.get(normalizeKey(group._id));
    if (!label) return;
    const current = totals.get(label) || { label, projectCount: 0, minPrice: null };
    current.projectCount += group.projectCount;
    if (
      typeof group.minPrice === 'number' &&
      group.minPrice > 0 &&
      (current.minPrice === null || group.minPrice < current.minPrice)
    ) {
      current.minPrice = group.minPrice;
    }
    totals.set(label, current);
  });

  return filters
    .filter((filter) => totals.has(filter.label))
    .map((filter) => {
      const item = totals.get(filter.label);
      return {
        label: item.label,
        projectCount: item.projectCount,
        minPrice: item.minPrice ? formatCrore(item.minPrice) : '',
      };
    });
}

/**
 * Find a published city by slug (or case-insensitive name).
 */
async function findPublishedCity(slug) {
  const cleanSlug = (slug || '').toLowerCase().trim();
  return City.findOne({
    status: 'published',
    $or: [
      { slug: cleanSlug },
      { name: new RegExp(`^${escapeRegex(cleanSlug.replace(/-/g, ' '))}$`, 'i') },
      { name: new RegExp(`^${escapeRegex(cleanSlug)}$`, 'i') },
    ],
  }).lean();
}

function formatCrore(value) {
  return value ? `₹${(value / 10000000).toFixed(2)} Cr*` : 'Price On Request';
}

/**
 * City introduction text. The City model already has a `description` field, so
 * no new field is needed. When editors leave it empty, build a truthful
 * description from the aggregates of the same request.
 */
/**
 * Counts shown on a card must equal the result count the Search Page returns
 * for the same link. The Search Page uses one fuzzy query for a location (q=)
 * and broader property-type rules, so those counts are computed here with the
 * exact same predicates in one extra aggregation each.
 */
function searchKeywordMatch(baseMatch, value) {
  const regex = new RegExp(escapeRegex(value), 'i');
  return {
    ...baseMatch,
    $or: [
      { title: regex },
      { location: regex },
      { city: regex },
      { microMarket: regex },
      { developer: regex },
      { keywords: regex },
      { secondaryKeywords: regex },
      { categories: regex },
    ],
  };
}

function propertyTypeMatch(baseMatch, label) {
  const key = normalizeKey(label);
  if (key === 'high rise') {
    return {
      ...baseMatch,
      $or: [
        { propertyType: /high\s*rise/i },
        { propertyType: /apartments/i },
        { elevation: /(G\s*\+\s*(1[0-9]|[2-9][0-9])|[2-9]B)/i },
      ],
    };
  }
  if (key === 'low rise') {
    return {
      ...baseMatch,
      $or: [
        { propertyType: /low\s*rise/i },
        { elevation: /(G\s*\+\s*[1-4]\b|Floors)/i },
        { unitConfigurations: /Floors/i },
      ],
    };
  }
  if (key === 'plots') {
    return {
      ...baseMatch,
      $or: [{ propertyType: /plot/i }, { unitConfigurations: /plot/i }],
    };
  }
  return {
    ...baseMatch,
    $or: [{ propertyType: /commercial/i }, { categories: /commercial/i }],
  };
}

async function attachSearchCounts(baseMatch, microMarkets, propertyTypes) {
  const facets = {};
  microMarkets.forEach((item, index) => {
    facets[`l${index}`] = [
      { $match: searchKeywordMatch(baseMatch, item.name) },
      { $count: 'count' },
    ];
  });
  PROPERTY_TYPE_FILTERS.forEach((filter, index) => {
    facets[`t${index}`] = [
      { $match: propertyTypeMatch(baseMatch, filter.label) },
      { $count: 'count' },
    ];
  });

  if (Object.keys(facets).length === 0) return;

  const [result] = await Project.aggregate([{ $facet: facets }]);
  if (!result) return;

  microMarkets.forEach((item, index) => {
    const row = result[`l${index}`];
    if (Array.isArray(row) && row[0]) item.projectCount = row[0].count;
  });
  propertyTypes.forEach((item, index) => {
    const filterIndex = PROPERTY_TYPE_FILTERS.findIndex(
      (filter) => filter.label === item.label
    );
    const row = result[`t${filterIndex}`];
    if (filterIndex >= 0 && Array.isArray(row) && row[0]) item.projectCount = row[0].count;
  });
}

function buildCityDescription(city, { projectCount, developerCount, microMarkets, startingPrice }) {
  if (city.description && city.description.trim()) return city.description.trim();

  if (!projectCount) {
    return `${city.name}${city.state ? `, ${city.state}` : ''} is part of the Zvisory coverage area. New verified developments will be listed here as they are published.`;
  }

  const markets = microMarkets.slice(0, 3).map((item) => item.name);
  const marketText =
    markets.length > 0
      ? ` Key micro-markets include ${markets.join(', ')}.`
      : '';
  const priceText =
    startingPrice && startingPrice !== 'Price On Request'
      ? ` Homes here start from ${startingPrice}.`
      : '';
  const developerText =
    developerCount > 0
      ? ` ${developerCount} verified ${developerCount === 1 ? 'developer has' : 'developers have'} live projects in this city.`
      : '';

  return `Explore ${projectCount} verified ${projectCount === 1 ? 'development' : 'developments'} in ${city.name}${city.state ? `, ${city.state}` : ''}.${priceText}${marketText}${developerText}`;
}

/**
 * Build "Top Property Searches" links from the aggregates already computed for
 * the seven sections. No new model or CMS table is needed: every link uses the
 * existing Search Page filter contract.
 */
function buildTopSearches(city, { microMarkets, statuses, propertyTypes, priceRanges }) {
  const links = [];

  microMarkets.slice(0, 3).forEach((item) => {
    links.push({
      label: `Projects in ${item.name}, ${city.name}`,
      filters: { city: city.name, q: item.name },
    });
  });

  statuses.slice(0, 2).forEach((item) => {
    links.push({
      label: `${item.label} Projects in ${city.name}`,
      filters: { city: city.name, status: item.label },
    });
  });

  propertyTypes.slice(0, 2).forEach((item) => {
    links.push({
      label: `${item.label} in ${city.name}`,
      filters: { city: city.name, propertyType: item.label },
    });
  });

  priceRanges
    .filter((item) => item.projectCount > 0)
    .slice(0, 2)
    .forEach((item) => {
      links.push({
        label: `${item.label} Properties in ${city.name}`,
        filters: { city: city.name, budget: item.label },
      });
    });

  return links;
}

/**
 * Public: List published cities with real-time published project counts
 * GET /api/v1/cities
 */
export const getPublicCities = asyncHandler(async (req, res) => {
  const { search, sort = 'featured', limit } = req.query;

  const query = { status: 'published' };

  if (search && search.trim()) {
    const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    query.$or = [{ name: regex }, { state: regex }, { slug: regex }];
  }

  // Aggregate published project counts grouped by lowercase city name
  const [cities, projectCounts] = await Promise.all([
    City.find(query).lean(),
    Project.aggregate([
      { $match: { status: 'published' } },
      { $group: { _id: { $toLower: '$city' }, count: { $sum: 1 }, minPrice: { $min: '$priceNumeric' } } },
    ]),
  ]);

  const countMap = new Map();
  const priceMap = new Map();
  projectCounts.forEach((pc) => {
    if (pc._id) {
      countMap.set(pc._id, pc.count);
      if (pc.minPrice) priceMap.set(pc._id, pc.minPrice);
    }
  });

  // Attach live counts and format response
  let result = cities.map((city) => {
    const key = (city.name || '').toLowerCase().trim();
    const liveCount = countMap.get(key) || 0;
    const minNumeric = priceMap.get(key);

    return {
      _id: city._id,
      id: city.slug,
      name: city.name,
      slug: city.slug,
      state: city.state || '',
      country: city.country || 'India',
      image: city.image || city.coverImage || 'https://images.unsplash.com/photo-1570129477492-45c003edd2be?auto=format&fit=crop&w=1600&q=80',
      coverImage: city.image || city.coverImage || '',
      startingPrice: city.startingPrice || (minNumeric ? `₹${(minNumeric / 10000000).toFixed(2)} Cr*` : '₹1.5 Cr*'),
      shortDescription: city.shortDescription || '',
      description: city.description || '',
      highlights: city.highlights || [],
      localities: city.localities || [],
      gallery: city.gallery || [],
      isFeatured: Boolean(city.isFeatured),
      projectCount: liveCount,
      status: city.status,
      seo: city.seo || {},
      createdAt: city.createdAt,
      updatedAt: city.updatedAt,
    };
  });

  // Sort
  if (sort === 'name_asc') {
    result.sort((a, b) => a.name.localeCompare(b.name));
  } else if (sort === 'name_desc') {
    result.sort((a, b) => b.name.localeCompare(a.name));
  } else if (sort === 'projects_desc') {
    result.sort((a, b) => b.projectCount - a.projectCount);
  } else {
    // Featured first, then highest project count
    result.sort((a, b) => {
      if (a.isFeatured !== b.isFeatured) return b.isFeatured ? 1 : -1;
      return b.projectCount - a.projectCount;
    });
  }

  if (limit) {
    const limitNum = parseInt(limit, 10);
    if (!isNaN(limitNum) && limitNum > 0) {
      result = result.slice(0, limitNum);
    }
  }

  res.status(200).json({
    success: true,
    count: result.length,
    data: result,
  });
});

/**
 * Public: Get published city details by slug
 * GET /api/v1/cities/:slug
 */
export const getPublicCityBySlug = asyncHandler(async (req, res, next) => {
  const { slug } = req.params;
  const cleanSlug = (slug || '').toLowerCase().trim();

  // Find published city by slug or case-insensitive name
  const city = await City.findOne({
    status: 'published',
    $or: [
      { slug: cleanSlug },
      { name: new RegExp(`^${cleanSlug.replace(/-/g, ' ')}$`, 'i') },
      { name: new RegExp(`^${cleanSlug}$`, 'i') },
    ],
  }).lean();

  if (!city) {
    return next(new AppError('City not found or is not currently published', 404));
  }

  // Count published projects
  const escapedName = city.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const publishedProjectsCount = await Project.countDocuments({
    status: 'published',
    city: { $regex: new RegExp(`^${escapedName}$`, 'i') },
  });

  res.status(200).json({
    success: true,
    data: {
      ...city,
      coverImage: city.image || city.coverImage,
      projectCount: publishedProjectsCount,
      publishedProjectsCount,
    },
  });
});

/**
 * Public: Get every City Page section for a city in one response
 * GET /api/v1/cities/:slug/overview
 */
export const getPublicCityOverview = asyncHandler(async (req, res, next) => {
  const { slug } = req.params;

  if (!slug || !CITY_SLUG_PATTERN.test(slug.trim())) {
    return next(new AppError('Invalid city identifier', 400));
  }

  const featuredLimit = Math.min(12, Math.max(1, parseInt(req.query.featuredLimit, 10) || 6));
  const developerLimit = Math.min(12, Math.max(1, parseInt(req.query.developerLimit, 10) || 8));

  const city = await findPublishedCity(slug);
  if (!city) {
    return next(new AppError('City not found or is not currently published', 404));
  }

  // Every project section uses the same city scope and public status filter.
  const baseMatch = {
    status: 'published',
    city: { $regex: new RegExp(`^${escapeRegex(city.name)}$`, 'i') },
  };

  // A micromarket must be a sub-locality. Protect against dirty records that
  // contain another city name (for example a Hyderabad project saved with
  // microMarket "Chennai"), so the page never shows a wrong location.
  const publishedCityNames = await Project.distinct('city', { status: 'published' });
  const cityNamePatterns = [...new Set([...publishedCityNames, ...OTHER_CITY_NAMES])]
    .filter((name) => name && name.trim())
    .map((name) => new RegExp(`^${escapeRegex(name.trim())}$`, 'i'));

  const [projectCount, featuredProjects, microMarketGroups, statusGroups, typeGroups, priceGroups, developerGroups, priceStats] =
    await Promise.all([
      Project.countDocuments(baseMatch),
      Project.find({ ...baseMatch, featured: true })
        .sort({ createdAt: -1 })
        .limit(featuredLimit)
        .select(PROJECT_CARD_FIELDS)
        .lean(),
      Project.aggregate([
        {
          $match: {
            ...baseMatch,
            // Never the city itself and never another city name.
            microMarket: { $nin: [null, '', ...cityNamePatterns] },
          },
        },
        {
          $group: {
            _id: '$microMarket',
            projectCount: { $sum: 1 },
            minPrice: { $min: '$priceNumeric' },
            unitSizes: { $addToSet: '$unitSizes' },
          },
        },
        { $sort: { projectCount: -1, _id: 1 } },
      ]),
      Project.aggregate([
        { $match: { ...baseMatch, launchStatus: { $nin: [null, ''] } } },
        {
          $group: {
            _id: '$launchStatus',
            projectCount: { $sum: 1 },
            minPrice: { $min: '$priceNumeric' },
          },
        },
        { $sort: { projectCount: -1, _id: 1 } },
      ]),
      Project.aggregate([
        { $match: { ...baseMatch, propertyType: { $nin: [null, ''] } } },
        {
          $group: {
            _id: '$propertyType',
            projectCount: { $sum: 1 },
            minPrice: { $min: '$priceNumeric' },
          },
        },
        { $sort: { projectCount: -1, _id: 1 } },
      ]),
      Project.aggregate([
        { $match: { ...baseMatch, priceNumeric: { $gt: 0 } } },
        {
          $project: {
            _id: 0,
            label: {
              $switch: {
                branches: PRICE_RANGES.filter((range) => range.max !== null).map((range) => ({
                  case: { $lt: ['$priceNumeric', range.max] },
                  then: range.label,
                })),
                default: PRICE_RANGES[PRICE_RANGES.length - 1].label,
              },
            },
          },
        },
        { $group: { _id: '$label', projectCount: { $sum: 1 } } },
      ]),
      // Featured developers are the developers with the most featured projects
      // inside the city, then the most projects. No new developer field needed.
      Project.aggregate([
        { $match: baseMatch },
        {
          $group: {
            _id: { $toLower: '$developer' },
            name: { $first: '$developer' },
            projectCount: { $sum: 1 },
            featuredProjectCount: { $sum: { $cond: [{ $eq: ['$featured', true] }, 1, 0] } },
            minPrice: { $min: '$priceNumeric' },
          },
        },
        { $sort: { featuredProjectCount: -1, projectCount: -1, name: 1 } },
      ]),
      // City-wide minimum price for the "Starting Price" statistic.
      Project.aggregate([
        { $match: { ...baseMatch, priceNumeric: { $gt: 0 } } },
        { $group: { _id: null, minPrice: { $min: '$priceNumeric' } } },
      ]),
    ]);

  const microMarkets = microMarketGroups.map((item) => {
    const area = (item.unitSizes || []).find((value) => value && value.trim()) || '';
    return {
      name: item._id,
      projectCount: item.projectCount,
      startingPrice: item.minPrice > 0 ? formatCrore(item.minPrice) : '',
      unitSizes: area,
    };
  });
  const statuses = mapSupportedGroups(statusGroups, STATUS_FILTERS);
  const propertyTypes = mapSupportedGroups(typeGroups, PROPERTY_TYPE_FILTERS);
  const startingPrice = priceStats[0]?.minPrice > 0 ? formatCrore(priceStats[0].minPrice) : '';

  // Make every card count equal the Search Page result count for its link.
  await attachSearchCounts(baseMatch, microMarkets, propertyTypes);

  const priceCountMap = new Map(priceGroups.map((item) => [item._id, item.projectCount]));
  const priceRanges = PRICE_RANGES.map((range) => ({
    label: range.label,
    min: range.min,
    max: range.max,
    projectCount: priceCountMap.get(range.label) || 0,
  }));

  // Developer master records (logo, slug, HQ) in one query, matched by name.
  const developerDocs = await Developer.find({ status: 'published' })
    .select('name slug logo headquarters shortDescription')
    .lean();
  const developerDocMap = new Map(developerDocs.map((doc) => [(doc.name || '').toLowerCase(), doc]));

  const featuredDevelopers = developerGroups
    .filter((group) => group.name && group.name.trim())
    .slice(0, developerLimit)
    .map((group) => {
    const doc = developerDocMap.get((group.name || '').toLowerCase());
    return {
      _id: doc?._id || null,
      id: doc?.slug || (group.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      name: group.name,
      slug: doc?.slug || (group.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      logo: doc?.logo || '',
      headquarters: doc?.headquarters || '',
      shortDescription: doc?.shortDescription || '',
      projectCount: group.projectCount,
      featuredProjectCount: group.featuredProjectCount,
      minPrice: formatCrore(group.minPrice),
      citiesActive: [city.name],
    };
  });

  const developerCount = developerGroups.filter((group) => group.name && group.name.trim()).length;
  const cityDescription = buildCityDescription(city, {
    projectCount,
    developerCount,
    microMarkets,
    startingPrice,
  });

  res.status(200).json({
    success: true,
    data: {
      city: {
        _id: city._id,
        id: city.slug,
        slug: city.slug,
        name: city.name,
        state: city.state || '',
        country: city.country || 'India',
        image: city.image || city.coverImage || '',
        coverImage: city.image || city.coverImage || '',
        startingPrice: startingPrice || city.startingPrice || '',
        shortDescription: city.shortDescription || '',
        description: cityDescription,
        highlights: city.highlights || [],
        localities: city.localities || [],
        gallery: city.gallery || [],
        seo: city.seo || {},
        status: city.status,
        projectCount,
        developerCount,
        microMarketCount: microMarkets.length,
      },
      featuredProjects,
      projectsByLocation: microMarkets,
      projectsByStatus: statuses,
      projectsByType: propertyTypes,
      projectsByPriceRange: priceRanges,
      featuredDevelopers,
      topSearches: buildTopSearches(city, {
        microMarkets,
        statuses,
        propertyTypes,
        priceRanges,
      }),
    },
  });
});

/**
 * Public: Get published projects belonging to a city
 * GET /api/v1/cities/:slug/projects
 */
export const getPublicCityProjects = asyncHandler(async (req, res, next) => {
  const { slug } = req.params;
  const { page = 1, limit = 12, sort = 'newest', propertyType, category } = req.query;
  const cleanSlug = (slug || '').toLowerCase().trim();

  const city = await City.findOne({
    status: 'published',
    $or: [
      { slug: cleanSlug },
      { name: new RegExp(`^${cleanSlug.replace(/-/g, ' ')}$`, 'i') },
      { name: new RegExp(`^${cleanSlug}$`, 'i') },
    ],
  }).lean();

  if (!city) {
    return next(new AppError('City not found or is not currently published', 404));
  }

  const escapedName = city.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const projectQuery = {
    status: 'published',
    city: { $regex: new RegExp(`^${escapedName}$`, 'i') },
  };

  if (propertyType && propertyType !== 'All') {
    projectQuery.propertyType = propertyType;
  }
  if (category && category !== 'All') {
    projectQuery.categories = category;
  }

  const sortMap = {
    newest: { createdAt: -1 },
    oldest: { createdAt: 1 },
    price_asc: { priceNumeric: 1 },
    price_desc: { priceNumeric: -1 },
    name_asc: { title: 1 },
    name_desc: { title: -1 },
  };
  const sortOption = sortMap[sort] || sortMap.newest;

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 12));
  const skip = (pageNum - 1) * limitNum;

  const [projects, total] = await Promise.all([
    Project.find(projectQuery).sort(sortOption).skip(skip).limit(limitNum).lean(),
    Project.countDocuments(projectQuery),
  ]);

  res.status(200).json({
    success: true,
    city: {
      id: city.slug,
      name: city.name,
      slug: city.slug,
    },
    total,
    totalPages: Math.ceil(total / limitNum) || 1,
    page: pageNum,
    count: projects.length,
    data: projects,
  });
});

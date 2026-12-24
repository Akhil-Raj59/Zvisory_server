import Project from '../models/project.model.js';
import ProjectDetail from '../models/projectDetail.model.js';
import City from '../models/city.model.js';
import Locality from '../models/locality.model.js';
import asyncHandler from '../middleware/asyncHandler.middleware.js';
import AppError from '../utils/appError.js';
import { escapeRegex, serializeProject } from '../services/locationHierarchy.service.js';
import { CITY_ALIASES } from '../config/searchAliases.js';
import {
  applyBhkFilter,
  normalizeText,
  parseSearchQuery,
  searchProjectsByText,
} from '../services/search.service.js';

const PROJECT_POPULATE = [
  { path: 'cityId', select: 'name slug state' },
  { path: 'localityId', select: 'name slug' },
];

// List and search cards do not use these fields. Exclude them from list payloads
// to keep responses small. Detail endpoints still return the full document.
const PROJECT_LIST_EXCLUDE = '-keywords -secondaryKeywords -seo -gtag -createdBy -updatedBy';

// Filter option values change rarely. Cache them briefly to avoid repeating
// distinct scans on every search page mount.
const FILTER_OPTIONS_TTL_MS = 60 * 1000;
let filterOptionsCache = { data: null, expiresAt: 0 };

async function resolveCityFilter(value) {
  if (!value) return null;
  const text = String(value).trim();
  if (!text || text === 'All') return null;
  if (/^[0-9a-fA-F]{24}$/.test(text)) return City.findById(text).select('_id').lean();
  const or = [{ slug: text.toLowerCase() }, { name: new RegExp(`^${escapeRegex(text)}$`, 'i') }];
  const aliasCity = CITY_ALIASES[normalizeText(text)];
  if (aliasCity) {
    or.push({ slug: normalizeText(aliasCity).replace(/\s+/g, '-') });
    or.push({ name: new RegExp(`^${escapeRegex(aliasCity)}$`, 'i') });
  }
  return City.findOne({ $or: or }).select('_id').lean();
}

async function resolveLocalityFilter(value, cityId = null) {
  if (!value) return null;
  const text = String(value).trim();
  if (!text || text === 'All') return null;
  if (/^[0-9a-fA-F]{24}$/.test(text)) return { _id: text };
  const regex = new RegExp(`^(?:${escapeRegex(text)}|${escapeRegex(text.replace(/-/g, ' '))})$`, 'i');
  const filter = { $or: [{ slug: text.toLowerCase() }, { name: regex }], ...(cityId ? { cityId } : {}) };
  return Locality.findOne(filter).select('_id').lean();
}

/**
 * Public: Get published projects with multi-filter search, sorting, and pagination
 */
export const getProjects = asyncHandler(async (req, res) => {
  const {
    q,
    search,
    city,
    locality,
    developer,
    category,
    propertyType,
    status: launchStatus,
    unitConfig,
    budget,
    minPrice,
    maxPrice,
    featured,
    sort = 'newest',
    page = 1,
    limit = 12,
  } = req.query;

  // Base query: ONLY published projects for public endpoints
  const query = { status: 'published' };

  // Resolve hierarchy filters to ObjectId references.
  const cityDoc = await resolveCityFilter(city);
  if (city && city !== 'All' && !cityDoc) {
    return res.status(200).json({
      success: true,
      count: 0,
      total: 0,
      page: Math.max(1, parseInt(page, 10) || 1),
      totalPages: 1,
      limit: Math.min(100, Math.max(1, parseInt(limit, 10) || 12)),
      data: [],
    });
  }
  if (cityDoc) query.cityId = cityDoc._id;

  const localityDoc = await resolveLocalityFilter(locality, cityDoc?._id);
  if (locality && locality !== 'All' && !localityDoc) {
    return res.status(200).json({
      success: true,
      count: 0,
      total: 0,
      page: Math.max(1, parseInt(page, 10) || 1),
      totalPages: 1,
      limit: Math.min(100, Math.max(1, parseInt(limit, 10) || 12)),
      data: [],
    });
  }
  if (localityDoc) query.localityId = localityDoc._id;

  // Search keyword matches project text plus hierarchy names.
  const searchTerm = (q || search || '').trim();
  let parsedTextSearch = null;
  if (searchTerm) {
    const parsed = parseSearchQuery(searchTerm);
    if (parsed.bhk) applyBhkFilter(query, parsed.bhk);
    if (parsed.groups.length > 0) {
      parsedTextSearch = parsed;
    } else if (!parsed.bhk) {
      // A non-empty query with no searchable terms (for example "!!!" or a stopword
      // such as "the") must not behave like an empty query and return everything.
      return res.status(200).json({
        success: true,
        count: 0,
        total: 0,
        page: Math.max(1, parseInt(page, 10) || 1),
        totalPages: 1,
        limit: Math.min(100, Math.max(1, parseInt(limit, 10) || 12)),
        data: [],
      });
    }
  }
  // Keep the hierarchy regex lookup for callers that only use the structured
  // helpers on other endpoints. Main text search now uses search.service.js.

  // Developer filter
  if (developer && developer !== 'All') {
    query.developer = { $regex: new RegExp(`^${developer.trim()}$`, 'i') };
  }

  // Category filter
  if (category && category !== 'All') {
    query.categories = { $elemMatch: { $regex: new RegExp(`^${category.trim()}$`, 'i') } };
  }

  // Property Type filter
  if (propertyType && propertyType !== 'All') {
    const pt = propertyType.trim();
    if (/high\s*rise/i.test(pt)) {
      query.$and = query.$and || [];
      query.$and.push({
        $or: [
          { propertyType: /high\s*rise/i },
          { propertyType: /apartments/i },
          { elevation: /(G\s*\+\s*(1[0-9]|[2-9][0-9])|[2-9]B)/i },
        ],
      });
    } else if (/low\s*rise/i.test(pt)) {
      query.$and = query.$and || [];
      query.$and.push({
        $or: [
          { propertyType: /low\s*rise/i },
          { elevation: /(G\s*\+\s*[1-4]\b|Floors)/i },
          { unitConfigurations: /Floors/i },
        ],
      });
    } else if (/plot/i.test(pt)) {
      query.$and = query.$and || [];
      query.$and.push({
        $or: [
          { propertyType: /plot/i },
          { unitConfigurations: /plot/i },
        ],
      });
    } else if (/commercial/i.test(pt)) {
      query.$and = query.$and || [];
      query.$and.push({
        $or: [
          { propertyType: /commercial/i },
          { categories: /commercial/i },
        ],
      });
    } else {
      query.propertyType = { $regex: new RegExp(`^${pt}$`, 'i') };
    }
  }

  // Launch Status filter
  if (launchStatus && launchStatus !== 'All') {
    const ls = launchStatus.trim();
    if (/ready/i.test(ls)) {
      query.$and = query.$and || [];
      query.$and.push({
        $or: [
          { launchStatus: /ready/i },
          { possessionText: /ready/i },
          { launchStatus: /Dec 202[5-7]/i },
        ],
      });
    } else if (/new\s*launch/i.test(ls)) {
      query.launchStatus = { $regex: /new\s*launch/i };
    } else if (/pre.*launch/i.test(ls)) {
      query.launchStatus = { $regex: /pre.*launch/i };
    } else if (/under\s*construction/i.test(ls)) {
      query.launchStatus = { $regex: /under\s*construction/i };
    } else {
      query.launchStatus = { $regex: new RegExp(`^${ls}$`, 'i') };
    }
  }

  // Unit Configuration / BHK filter
  if (unitConfig && unitConfig !== 'All') {
    const uc = unitConfig.trim();
    if (/4\+|5/i.test(uc)) {
      query.unitConfigurations = { $elemMatch: { $regex: /(4\+|5|6|Sky Villas)/i } };
    } else {
      const numMatch = uc.match(/(\d+)/);
      if (numMatch) {
        const digit = numMatch[1];
        query.unitConfigurations = {
          $elemMatch: { $regex: new RegExp(`(^|\\b|&\\s*)${digit}(\\s*BHK|\\b|$)`, 'i') },
        };
      } else {
        query.unitConfigurations = { $elemMatch: { $regex: new RegExp(uc, 'i') } };
      }
    }
  }

  // Featured flag
  if (featured === 'true' || featured === true) {
    query.featured = true;
  }

  // Budget range parsing
  if (budget && budget !== 'All') {
    const normalizedBudget = budget.replace(/[\u2013\u2014]/g, '-').trim();
    switch (normalizedBudget) {
      case 'Under 1 Cr':
        query.priceNumeric = { $gt: 0, $lt: 10000000 };
        break;
      case '1 - 2 Cr':
        query.priceNumeric = { $gte: 10000000, $lt: 20000000 };
        break;
      case '2 - 3 Cr':
        query.priceNumeric = { $gte: 20000000, $lt: 30000000 };
        break;
      case '3 - 5 Cr':
        query.priceNumeric = { $gte: 30000000, $lt: 50000000 };
        break;
      case '5 Cr +':
      case '5 Cr+':
      case 'Above 5 Cr':
        query.priceNumeric = { $gte: 50000000 };
        break;
      case 'Under 1.5 Cr':
        query.priceNumeric = { $gt: 0, $lt: 15000000 };
        break;
      case '1.5 - 3 Cr':
        query.priceNumeric = { $gte: 15000000, $lt: 30000000 };
        break;
      default:
        break;
    }
  }

  // Custom numeric price range
  if (minPrice || maxPrice) {
    query.priceNumeric = query.priceNumeric || {};
    if (minPrice) query.priceNumeric.$gte = Number(minPrice);
    if (maxPrice) query.priceNumeric.$lte = Number(maxPrice);
  }

  // Sorting
  const sortMap = {
    price_asc: { priceNumeric: 1, createdAt: -1 },
    price_desc: { priceNumeric: -1, createdAt: -1 },
    name_asc: { title: 1 },
    name_desc: { title: -1 },
    newest: { createdAt: -1 },
    oldest: { createdAt: 1 },
  };
  const sortOption = sortMap[sort] || sortMap.newest;

  // Pagination
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 12));
  const skip = (pageNum - 1) * limitNum;

  if (parsedTextSearch) {
    const { docs, total } = await searchProjectsByText({
      parsed: parsedTextSearch,
      structuralQuery: query,
      sortOption,
      explicitSort: Boolean(req.query.sort),
      page: pageNum,
      limit: limitNum,
    });
    const projects = docs.map(serializeProject);
    return res.status(200).json({
      success: true,
      count: projects.length,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum) || 1,
      limit: limitNum,
      data: projects,
    });
  }

  const [projectDocs, total] = await Promise.all([
    Project.find(query)
      .select(PROJECT_LIST_EXCLUDE)
      .populate(PROJECT_POPULATE)
      .sort(sortOption)
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Project.countDocuments(query),
  ]);
  const projects = projectDocs.map(serializeProject);

  res.status(200).json({
    success: true,
    count: projects.length,
    total,
    page: pageNum,
    totalPages: Math.ceil(total / limitNum) || 1,
    limit: limitNum,
    data: projects,
  });
});

/**
 * Public: Get distinct filter options from real published database records
 */
export const getProjectFilters = asyncHandler(async (_req, res) => {
  if (filterOptionsCache.data && Date.now() < filterOptionsCache.expiresAt) {
    return res.status(200).json({ success: true, data: filterOptionsCache.data });
  }

  const [cities, developers, propertyTypes, rawCategories, rawUnitConfigs, launchStatuses, localities] =
    await Promise.all([
      Project.distinct('city', { status: 'published' }),
      Project.distinct('developer', { status: 'published' }),
      Project.distinct('propertyType', { status: 'published' }),
      Project.distinct('categories', { status: 'published' }),
      Project.distinct('unitConfigurations', { status: 'published' }),
      Project.distinct('launchStatus', { status: 'published' }),
      Locality.distinct('name', { isActive: true }),
    ]);

  // Clean and deduplicate arrays
  const categories = Array.from(new Set(rawCategories.flat().filter(Boolean))).sort();
  const unitConfigs = Array.from(new Set(rawUnitConfigs.flat().filter(Boolean))).sort();

  const data = {
    cities: cities.filter(Boolean).sort(),
    localities: localities.filter(Boolean).sort(),
    developers: developers.filter(Boolean).sort(),
    propertyTypes: propertyTypes.filter(Boolean).sort(),
    categories,
    unitConfigs,
    launchStatuses: launchStatuses.filter(Boolean).sort(),
    budgetRanges: ['Under 1 Cr', '1 – 2 Cr', '2 – 3 Cr', '3 – 5 Cr', '5 Cr +'],
  };
  filterOptionsCache = { data, expiresAt: Date.now() + FILTER_OPTIONS_TTL_MS };

  res.status(200).json({ success: true, data });
});

/**
 * Public: Get project by slug, joined with its full ProjectDetails
 */
export const getProjectBySlug = asyncHandler(async (req, res, next) => {
  const { slug } = req.params;
  const cleanSlug = slug.toLowerCase().trim();

  // Find published project by slug or primary keyword
  const projectDoc = await Project.findOne({
    status: 'published',
    $or: [{ slug: cleanSlug }, { keywords: cleanSlug }],
  })
    .populate(PROJECT_POPULATE)
    .lean();

  if (!projectDoc) {
    return next(new AppError('Project not found or is not currently published', 404));
  }
  const project = serializeProject(projectDoc);

  // Fetch full details
  const details = await ProjectDetail.findOne({ projectId: project._id }).lean();

  res.status(200).json({
    success: true,
    data: {
      ...project,
      details: details || null,
    },
  });
});

/**
 * Public: Get featured projects for homepage
 */
export const getFeaturedProjects = asyncHandler(async (req, res) => {
  const limit = Math.min(20, Math.max(1, parseInt(req.query.limit, 10) || 6));

  let projectDocs = await Project.find({ status: 'published', featured: true })
    .populate(PROJECT_POPULATE)
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  // If fewer than limit featured projects, fill with latest published projects
  if (projectDocs.length < limit) {
    const additionalLimit = limit - projectDocs.length;
    const existingIds = projectDocs.map((p) => p._id);
    const additional = await Project.find({
      status: 'published',
      _id: { $nin: existingIds },
    })
      .populate(PROJECT_POPULATE)
      .sort({ createdAt: -1 })
      .limit(additionalLimit)
      .lean();

    projectDocs = [...projectDocs, ...additional];
  }
  const projects = projectDocs.map(serializeProject);

  res.status(200).json({
    success: true,
    count: projects.length,
    data: projects,
  });
});

/**
 * Public: Get similar projects recommendation
 */
export const getSimilarProjects = asyncHandler(async (req, res) => {
  const { id } = req.params; // slug or ID
  const limit = Math.min(10, Math.max(1, parseInt(req.query.limit, 10) || 3));

  const current = await Project.findOne({
    $or: [{ slug: id.toLowerCase().trim() }, { _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }],
  }).lean();

  if (!current) {
    return res.status(200).json({ success: true, count: 0, data: [] });
  }

  // Match by same city reference or same category
  const similarDocs = await Project.find({
    status: 'published',
    _id: { $ne: current._id },
    $or: [
      { cityId: current.cityId },
      { categories: { $in: current.categories } },
      { propertyType: current.propertyType },
    ],
  })
    .populate(PROJECT_POPULATE)
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();
  const similar = similarDocs.map(serializeProject);

  // Enrich similar projects with amenities from ProjectDetail for comparison table
  const similarIds = similar.map((p) => p._id);
  const detailsList = await ProjectDetail.find({ projectId: { $in: similarIds } })
    .select('projectId amenities')
    .lean();
  const detailsMap = new Map(detailsList.map((d) => [String(d.projectId), d]));

  const enriched = similar.map((p) => {
    const det = detailsMap.get(String(p._id));
    return det ? { ...p, details: { amenities: det.amenities } } : p;
  });

  res.status(200).json({
    success: true,
    count: enriched.length,
    data: enriched,
  });
});

/**
 * Public: Get cities with published project counts
 */
export const getCities = asyncHandler(async (_req, res) => {
  const cityAggregation = await Project.aggregate([
    { $match: { status: 'published' } },
    { $group: { _id: '$cityId', count: { $sum: 1 }, minPrice: { $min: '$priceNumeric' } } },
    { $sort: { count: -1 } },
  ]);

  const masterCities = await City.find().lean();
  const masterCityMap = new Map(masterCities.map((c) => [String(c._id), c]));

  const result = cityAggregation
    .map((agg) => {
      const master = masterCityMap.get(String(agg._id));
      if (!master) return null;
      return {
        name: master.name,
        slug: master.slug,
        count: agg.count,
        startingPrice:
          master.startingPrice ||
          (agg.minPrice ? `₹${(agg.minPrice / 10000000).toFixed(2)} Cr*` : '₹1.5 Cr*'),
        image:
          master.image ||
          'https://images.unsplash.com/photo-1570129477492-45c003edd2be?auto=format&fit=crop&w=1600&q=80',
      };
    })
    .filter(Boolean);

  res.status(200).json({
    success: true,
    data: result,
  });
});
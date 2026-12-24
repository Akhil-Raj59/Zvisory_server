import mongoose from 'mongoose';
import City from '../models/city.model.js';
import CityPageConfig from '../models/cityPageConfig.model.js';
import Developer from '../models/developer.model.js';
import Locality from '../models/locality.model.js';
import Project from '../models/project.model.js';
import {
  DEFAULT_PRICE_RANGES,
  PROPERTY_TYPE_FILTERS,
  SEARCH_FILTER_KEYS,
  STATUS_FILTERS,
} from '../config/cityPageDefinitions.js';
import { serializeProject } from './locationHierarchy.service.js';

export const PROJECT_CARD_FIELDS = [
  'title',
  'slug',
  'developer',
  'city',
  'cityId',
  'localityId',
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

const PROJECT_CARD_POPULATE = [
  { path: 'cityId', select: 'name slug' },
  { path: 'localityId', select: 'name slug' },
];

export function escapeRegex(value = '') {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function normalizeKey(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function formatCrore(value) {
  return value ? `₹${(value / 10000000).toFixed(2)} Cr*` : 'Price On Request';
}

export function getCityBaseMatch(city) {
  return {
    status: 'published',
    cityId: city._id,
  };
}

export async function findPublishedCity(slug) {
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

export function mapSupportedGroups(groups, filters) {
  const labelByKey = new Map();
  filters.forEach((filter) => {
    [filter.label, ...filter.aliases].forEach((alias) =>
      labelByKey.set(normalizeKey(alias), filter.label)
    );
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

async function attachTypeCounts(baseMatch, propertyTypes) {
  const facets = {};
  PROPERTY_TYPE_FILTERS.forEach((filter, index) => {
    facets[`t${index}`] = [
      { $match: propertyTypeMatch(baseMatch, filter.label) },
      { $count: 'count' },
    ];
  });
  if (Object.keys(facets).length === 0) return;
  const [result] = await Project.aggregate([{ $facet: facets }]);
  if (!result) return;
  propertyTypes.forEach((item) => {
    const filterIndex = PROPERTY_TYPE_FILTERS.findIndex((filter) => filter.label === item.label);
    const row = filterIndex >= 0 ? result[`t${filterIndex}`] : null;
    item.projectCount = Array.isArray(row) && row[0] ? row[0].count : 0;
  });
}

export async function computePriceRangeCounts(baseMatch, ranges) {
  if (!Array.isArray(ranges) || ranges.length === 0) return [];
  const facets = {};
  ranges.forEach((range, index) => {
    const min = Number(range.min) || 0;
    const price = min > 0 ? { $gte: min } : { $gt: 0 };
    if (range.max !== null && range.max !== undefined) {
      price.$lt = Number(range.max);
    }
    facets[`p${index}`] = [
      { $match: { ...baseMatch, priceNumeric: price } },
      { $count: 'count' },
    ];
  });
  const [result] = await Project.aggregate([{ $facet: facets }]);
  return ranges.map((range, index) => {
    const row = result ? result[`p${index}`] : null;
    return {
      label: range.label,
      min: range.min,
      max: range.max === undefined ? null : range.max,
      projectCount: Array.isArray(row) && row[0] ? row[0].count : 0,
    };
  });
}

function buildCityDescription(city, { projectCount, developerCount, localities, startingPrice }) {
  if (city.description && city.description.trim()) return city.description.trim();

  if (!projectCount) {
    return `${city.name}${city.state ? `, ${city.state}` : ''} is part of the Zvisory coverage area. New verified developments will be listed here as they are published.`;
  }

  const names = localities.slice(0, 3).map((item) => item.name);
  const localityText = names.length > 0 ? ` Key localities include ${names.join(', ')}.` : '';
  const priceText =
    startingPrice && startingPrice !== 'Price On Request'
      ? ` Homes here start from ${startingPrice}.`
      : '';
  const developerText =
    developerCount > 0
      ? ` ${developerCount} verified ${developerCount === 1 ? 'developer has' : 'developers have'} live projects in this city.`
      : '';

  return `Explore ${projectCount} verified ${projectCount === 1 ? 'development' : 'developments'} in ${city.name}${city.state ? `, ${city.state}` : ''}.${priceText}${localityText}${developerText}`;
}

export function buildTopSearches(city, { localities, statuses, propertyTypes, priceRanges }) {
  const links = [];

  localities.slice(0, 3).forEach((item) => {
    links.push({
      label: `Projects in ${item.name}, ${city.name}`,
      filters: { city: city.name, locality: item.slug || item.name },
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

function cleanPublicFilters(filters, cityName) {
  const source = filters && typeof filters === 'object' ? filters : {};
  const result = { city: cityName };
  SEARCH_FILTER_KEYS.forEach((key) => {
    if (key === 'city') return;
    const value = source[key];
    if (value === null || value === undefined) return;
    if (typeof value === 'number') {
      if (Number.isFinite(value)) result[key] = value;
      return;
    }
    const text = String(value).trim();
    if (text) result[key] = text;
  });
  return result;
}

function buildDeveloperEntry(group, doc, cityName) {
  const fallbackSlug = (group?.name || doc?.name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
  return {
    _id: doc?._id || null,
    id: doc?.slug || fallbackSlug,
    name: group?.name || doc?.name || '',
    slug: doc?.slug || fallbackSlug,
    logo: doc?.logo || '',
    headquarters: doc?.headquarters || '',
    shortDescription: doc?.shortDescription || '',
    projectCount: group?.projectCount || 0,
    featuredProjectCount: group?.featuredProjectCount || 0,
    minPrice: formatCrore(group?.minPrice),
    citiesActive: [cityName],
  };
}

export async function computeCityInsights(city) {
  const baseMatch = getCityBaseMatch(city);

  const [
    projectCount,
    localityGroups,
    localityDocs,
    statusGroups,
    typeGroups,
    developerGroups,
    priceStats,
  ] = await Promise.all([
    Project.countDocuments(baseMatch),
    Project.aggregate([
      { $match: baseMatch },
      {
        $group: {
          _id: '$localityId',
          projectCount: { $sum: 1 },
          minPrice: { $min: '$priceNumeric' },
          unitSizes: { $addToSet: '$unitSizes' },
        },
      },
    ]),
    Locality.find({ cityId: city._id, isActive: true }).sort({ displayOrder: 1, name: 1 }).lean(),
    Project.aggregate([
      { $match: { ...baseMatch, launchStatus: { $nin: [null, ''] } } },
      { $group: { _id: '$launchStatus', projectCount: { $sum: 1 }, minPrice: { $min: '$priceNumeric' } } },
      { $sort: { projectCount: -1, _id: 1 } },
    ]),
    Project.aggregate([
      { $match: { ...baseMatch, propertyType: { $nin: [null, ''] } } },
      { $group: { _id: '$propertyType', projectCount: { $sum: 1 }, minPrice: { $min: '$priceNumeric' } } },
      { $sort: { projectCount: -1, _id: 1 } },
    ]),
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
    Project.aggregate([
      { $match: { ...baseMatch, priceNumeric: { $gt: 0 } } },
      { $group: { _id: null, minPrice: { $min: '$priceNumeric' } } },
    ]),
  ]);

  const localityGroupMap = new Map(localityGroups.map((g) => [String(g._id), g]));
  const localities = localityDocs
    .map((loc) => {
      const group = localityGroupMap.get(String(loc._id));
      const area =
        (group?.unitSizes || []).find((value) => value && String(value).trim()) || '';
      return {
        _id: loc._id,
        localityId: String(loc._id),
        name: loc.name,
        slug: loc.slug,
        image: loc.image || '',
        isFeatured: Boolean(loc.isFeatured),
        displayOrder: loc.displayOrder || 0,
        projectCount: group?.projectCount || 0,
        startingPrice: group?.minPrice > 0 ? formatCrore(group.minPrice) : '',
        unitSizes: area,
      };
    })
    .sort((a, b) => b.projectCount - a.projectCount || a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));

  const statuses = mapSupportedGroups(statusGroups, STATUS_FILTERS);
  const propertyTypes = mapSupportedGroups(typeGroups, PROPERTY_TYPE_FILTERS);
  const startingPrice = priceStats[0]?.minPrice > 0 ? formatCrore(priceStats[0].minPrice) : '';

  await attachTypeCounts(baseMatch, propertyTypes);

  const developerDocs = await Developer.find({ status: 'published' })
    .select('name slug logo headquarters shortDescription')
    .lean();
  const developerDocMap = new Map(
    developerDocs.map((doc) => [(doc.name || '').toLowerCase(), doc])
  );

  return {
    baseMatch,
    projectCount,
    localities,
    statuses,
    propertyTypes,
    developerGroups: developerGroups.filter((group) => group.name && group.name.trim()),
    developerDocMap,
    startingPrice,
  };
}

export async function buildCityPageOverviewData(city, options = {}) {
  const featuredLimit = Math.min(12, Math.max(1, parseInt(options.featuredLimit, 10) || 6));

  const developerLimit = Math.min(20, Math.max(1, parseInt(options.developerLimit, 10) || 8));

  const [config, insights, featuredDocs] = await Promise.all([
    CityPageConfig.findOne({ city: city._id }).lean(),
    computeCityInsights(city),
    Project.find({ ...getCityBaseMatch(city), featured: true })
      .sort({ createdAt: -1 })
      .limit(featuredLimit)
      .select(PROJECT_CARD_FIELDS)
      .populate(PROJECT_CARD_POPULATE)
      .lean(),
  ]);
  const featuredProjects = featuredDocs.map(serializeProject);

  const {
    baseMatch,
    projectCount,
    localities: allLocalities,
    statuses: allStatuses,
    propertyTypes: allPropertyTypes,
    developerGroups,
    developerDocMap,
    startingPrice,
  } = insights;

  const localityById = new Map(allLocalities.map((item) => [String(item.localityId), item]));

  // City-specific Featured Developers: use the ordered list from City Page Config.
  // Fall back to the top city developers when the config has no entries.
  const developerGroupByKey = new Map(
    developerGroups.map((group) => [normalizeKey(group.name), group])
  );
  const configuredEntries = [...(config?.featuredDevelopers || [])]
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .filter((entry) => entry.developer);
  let featuredDevelopers = [];

  if (config && Array.isArray(config.featuredDevelopers) && config.featuredDevelopers.length > 0) {
    const enabledEntries = configuredEntries.filter((entry) => entry.enabled !== false);
    // Ignore malformed or unknown developer references so one bad entry
    // cannot crash the whole city overview response.
    const developerIds = enabledEntries
      .map((entry) => entry.developer)
      .filter((id) => Boolean(id) && mongoose.Types.ObjectId.isValid(String(id)));
    const developerDocs = developerIds.length
      ? await Developer.find({
          _id: { $in: developerIds },
          status: 'published',
        })
          .select('name slug logo headquarters shortDescription')
          .lean()
      : [];
    const docById = new Map(developerDocs.map((doc) => [String(doc._id), doc]));
    featuredDevelopers = enabledEntries
      .map((entry) => {
        const doc = docById.get(String(entry.developer));
        if (!doc) return null;
        const group = developerGroupByKey.get(normalizeKey(doc.name));
        return buildDeveloperEntry(group, doc, city.name);
      })
      .filter(Boolean);
  } else {
    const docByName = new Map();
    developerDocMap.forEach((doc, key) => {
      docByName.set(key, doc);
      docByName.set(normalizeKey(doc.name), doc);
    });
    featuredDevelopers = developerGroups
      .slice(0, developerLimit)
      .map((group) =>
        buildDeveloperEntry(
          group,
          docByName.get((group.name || '').toLowerCase()) || docByName.get(normalizeKey(group.name)),
          city.name
        )
      );
  }

  let projectsByLocation;
  let projectsByStatus;
  let projectsByType;
  let projectsByPriceRange;
  let topSearches;

  if (config) {
    projectsByLocation = [...(config.locations || [])]
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .filter((entry) => entry.enabled !== false)
      .map((entry) => localityById.get(String(entry.locality)))
      .filter(Boolean);

    const statusDefByKey = new Map(STATUS_FILTERS.map((item) => [item.key, item]));
    const statusByLabel = new Map(allStatuses.map((item) => [item.label, item]));
    projectsByStatus = [...(config.statuses || [])]
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .filter((entry) => entry.enabled !== false)
      .map((entry) => {
        const def = statusDefByKey.get(entry.key);
        if (!def) return null;
        return statusByLabel.get(def.label) || { label: def.label, projectCount: 0, minPrice: '' };
      })
      .filter(Boolean);

    const typeDefByKey = new Map(PROPERTY_TYPE_FILTERS.map((item) => [item.key, item]));
    const typeByLabel = new Map(allPropertyTypes.map((item) => [item.label, item]));
    projectsByType = [...(config.propertyTypes || [])]
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .filter((entry) => entry.enabled !== false)
      .map((entry) => {
        const def = typeDefByKey.get(entry.key);
        if (!def) return null;
        return typeByLabel.get(def.label) || { label: def.label, projectCount: 0, minPrice: '' };
      })
      .filter(Boolean);

    const enabledPriceRanges = [...(config.priceRanges || [])]
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .filter((entry) => entry.enabled !== false);
    projectsByPriceRange = await computePriceRangeCounts(baseMatch, enabledPriceRanges);

    topSearches = [...(config.topSearches || [])]
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .filter((entry) => entry.enabled !== false)
      .map((entry) => ({
        label: entry.label,
        filters: cleanPublicFilters(entry.filters, city.name),
      }));
  } else {
    projectsByLocation = allLocalities;
    projectsByStatus = allStatuses;
    projectsByType = allPropertyTypes;
    projectsByPriceRange = await computePriceRangeCounts(baseMatch, DEFAULT_PRICE_RANGES);
    topSearches = buildTopSearches(city, {
      localities: allLocalities,
      statuses: allStatuses,
      propertyTypes: allPropertyTypes,
      priceRanges: projectsByPriceRange,
    });
  }

  const developerCount = developerGroups.length;
  const cityDescription = buildCityDescription(city, {
    projectCount,
    developerCount,
    localities: projectsByLocation.length > 0 ? projectsByLocation : allLocalities,
    startingPrice,
  });

  return {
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
      gallery: city.gallery || [],
      seo: city.seo || {},
      status: city.status,
      projectCount,
      developerCount,
      localityCount: projectsByLocation.length,
    },
    featuredProjects,
    projectsByLocation,
    projectsByStatus,
    projectsByType,
    projectsByPriceRange,
    featuredDevelopers,
    topSearches,
  };
}

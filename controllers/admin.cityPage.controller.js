import mongoose from 'mongoose';
import City from '../models/city.model.js';
import CityPageConfig from '../models/cityPageConfig.model.js';
import Project from '../models/project.model.js';
import asyncHandler from '../middleware/asyncHandler.middleware.js';
import AppError from '../utils/appError.js';
import { cityPageConfigSchema } from '../validations/cityPage.validation.js';
import {
  DEFAULT_PRICE_RANGES,
  PROPERTY_TYPE_FILTERS,
  SEARCH_BUDGET_OPTIONS,
  SEARCH_FILTER_KEYS,
  SEARCH_PROPERTY_TYPES,
  SEARCH_STATUS_OPTIONS,
  SEARCH_UNIT_CONFIG_OPTIONS,
  STATUS_FILTERS,
} from '../config/cityPageDefinitions.js';
import {
  buildTopSearches,
  computeCityInsights,
  computePriceRangeCounts,
  formatCrore,
  normalizeKey,
} from '../services/cityPage.service.js';

async function loadCity(id) {
  const isObjectId = mongoose.Types.ObjectId.isValid(id);
  const city = await City.findOne(
    isObjectId ? { _id: id } : { slug: String(id).toLowerCase().trim() }
  ).lean();
  if (!city) throw new AppError('City not found', 404);
  return city;
}

async function buildAdminContext(city) {
  const insights = await computeCityInsights(city);
  const rawCategories = await Project.distinct('categories', insights.baseMatch);
  const categories = Array.from(
    new Set(rawCategories.flat().map((value) => String(value || '').trim()).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b));

  // Locations come from existing project micro-markets plus City localities.
  // Dirty values that are another city name are never offered.
  const locationMap = new Map();
  insights.microMarkets.forEach((item) => {
    locationMap.set(normalizeKey(item.name), {
      name: item.name,
      projectCount: item.projectCount,
      startingPrice: item.startingPrice || '',
      source: 'projects',
    });
  });
  (city.localities || []).forEach((raw) => {
    const name = String(raw || '').trim();
    if (!name) return;
    const key = normalizeKey(name);
    if (!key || insights.cityNameKeys.has(key) || locationMap.has(key)) return;
    locationMap.set(key, { name, projectCount: 0, startingPrice: '', source: 'city' });
  });
  const locations = [...locationMap.values()].sort(
    (a, b) => b.projectCount - a.projectCount || a.name.localeCompare(b.name)
  );

  // Developer options are existing Developer records with published projects
  // in this city, matched by the existing Project.developer name convention.
  const developers = [];
  insights.developerGroups.forEach((group) => {
    const doc = insights.developerDocMap.get((group.name || '').toLowerCase());
    if (!doc) return;
    developers.push({
      _id: String(doc._id),
      name: doc.name,
      slug: doc.slug,
      logo: doc.logo || '',
      headquarters: doc.headquarters || '',
      projectCount: group.projectCount,
      featuredProjectCount: group.featuredProjectCount,
      minPrice: formatCrore(group.minPrice),
    });
  });

  const statusOptions = STATUS_FILTERS.map((def) => {
    const found = insights.statuses.find((item) => item.label === def.label);
    return {
      key: def.key,
      label: def.label,
      projectCount: found?.projectCount || 0,
      minPrice: found?.minPrice || '',
    };
  });
  const propertyTypeOptions = PROPERTY_TYPE_FILTERS.map((def) => {
    const found = insights.propertyTypes.find((item) => item.label === def.label);
    return {
      key: def.key,
      label: def.label,
      projectCount: found?.projectCount || 0,
      minPrice: found?.minPrice || '',
    };
  });

  const defaultRanges = await computePriceRangeCounts(insights.baseMatch, DEFAULT_PRICE_RANGES);
  const defaultSearches = buildTopSearches(city, {
    microMarkets: insights.microMarkets,
    statuses: insights.statuses,
    propertyTypes: insights.propertyTypes,
    priceRanges: defaultRanges,
  });

  return {
    insights,
    categories,
    options: {
      locations,
      statuses: statusOptions,
      propertyTypes: propertyTypeOptions,
      developers,
      searchFilters: {
        statuses: SEARCH_STATUS_OPTIONS,
        propertyTypes: SEARCH_PROPERTY_TYPES,
        budgets: SEARCH_BUDGET_OPTIONS,
        unitConfigs: SEARCH_UNIT_CONFIG_OPTIONS,
        categories,
        developers: developers.map((item) => item.name),
        locations: locations.map((item) => item.name),
      },
    },
    defaultConfig: {
      locations: locations.map((item, index) => ({
        name: item.name,
        enabled: true,
        order: index,
      })),
      statuses: STATUS_FILTERS.map((item, index) => ({
        key: item.key,
        enabled: true,
        order: index,
      })),
      propertyTypes: PROPERTY_TYPE_FILTERS.map((item, index) => ({
        key: item.key,
        enabled: true,
        order: index,
      })),
      priceRanges: DEFAULT_PRICE_RANGES.map((item, index) => ({
        label: item.label,
        min: item.min,
        max: item.max,
        enabled: true,
        order: index,
      })),
      featuredDevelopers: developers.slice(0, 8).map((item, index) => ({
        developer: item._id,
        enabled: true,
        order: index,
      })),
      topSearches: defaultSearches.map((item, index) => ({
        label: item.label,
        filters: item.filters,
        enabled: true,
        order: index,
      })),
    },
  };
}

function serializeAdminConfig(city, configDoc, ctx) {
  const { options } = ctx;
  const warnings = [];

  if (!configDoc) {
    return {
      config: {
        locations: ctx.defaultConfig.locations.map((item) => ({
          ...item,
          available: true,
          projectCount:
            options.locations.find((loc) => normalizeKey(loc.name) === normalizeKey(item.name))
              ?.projectCount || 0,
        })),
        statuses: ctx.defaultConfig.statuses.map((item) => {
          const def = STATUS_FILTERS.find((s) => s.key === item.key);
          const option = options.statuses.find((s) => s.key === item.key);
          return {
            ...item,
            label: def?.label || item.key,
            projectCount: option?.projectCount || 0,
          };
        }),
        propertyTypes: ctx.defaultConfig.propertyTypes.map((item) => {
          const def = PROPERTY_TYPE_FILTERS.find((s) => s.key === item.key);
          const option = options.propertyTypes.find((s) => s.key === item.key);
          return {
            ...item,
            label: def?.label || item.key,
            projectCount: option?.projectCount || 0,
          };
        }),
        priceRanges: ctx.defaultConfig.priceRanges,
        featuredDevelopers: ctx.defaultConfig.featuredDevelopers.map((item) => {
          const option = options.developers.find((d) => d._id === item.developer);
          return {
            ...item,
            name: option?.name || '',
            slug: option?.slug || '',
            logo: option?.logo || '',
            projectCount: option?.projectCount || 0,
            available: Boolean(option),
          };
        }),
        topSearches: ctx.defaultConfig.topSearches,
      },
      warnings,
    };
  }

  const locationOptionMap = new Map(
    options.locations.map((item) => [normalizeKey(item.name), item])
  );
  const devOptionMap = new Map(options.developers.map((item) => [item._id, item]));
  const statusOptionMap = new Map(options.statuses.map((item) => [item.key, item]));
  const typeOptionMap = new Map(options.propertyTypes.map((item) => [item.key, item]));

  const locations = [...(configDoc.locations || [])]
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((entry) => {
      const option = locationOptionMap.get(normalizeKey(entry.name));
      if (!option) {
        warnings.push(
          `Location "${entry.name}" is selected but has no active projects or is not available for ${city.name}.`
        );
      }
      return {
        name: entry.name,
        enabled: entry.enabled !== false,
        order: entry.order ?? 0,
        available: Boolean(option),
        projectCount: option?.projectCount || 0,
      };
    });

  const statuses = [...(configDoc.statuses || [])]
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((entry) => {
      const def = STATUS_FILTERS.find((item) => item.key === entry.key);
      if (!def) {
        warnings.push(`Status "${entry.key}" is not supported and is ignored.`);
        return null;
      }
      const option = statusOptionMap.get(entry.key);
      return {
        key: entry.key,
        label: def.label,
        enabled: entry.enabled !== false,
        order: entry.order ?? 0,
        projectCount: option?.projectCount || 0,
      };
    })
    .filter(Boolean);

  const propertyTypes = [...(configDoc.propertyTypes || [])]
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((entry) => {
      const def = PROPERTY_TYPE_FILTERS.find((item) => item.key === entry.key);
      if (!def) {
        warnings.push(`Property type "${entry.key}" is not supported and is ignored.`);
        return null;
      }
      const option = typeOptionMap.get(entry.key);
      return {
        key: entry.key,
        label: def.label,
        enabled: entry.enabled !== false,
        order: entry.order ?? 0,
        projectCount: option?.projectCount || 0,
      };
    })
    .filter(Boolean);

  const priceRanges = [...(configDoc.priceRanges || [])]
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((entry) => ({
      label: entry.label,
      min: entry.min,
      max: entry.max === undefined ? null : entry.max,
      enabled: entry.enabled !== false,
      order: entry.order ?? 0,
    }));

  const featuredDevelopers = [...(configDoc.featuredDevelopers || [])]
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((entry) => {
      const id = String(entry.developer);
      const option = devOptionMap.get(id);
      if (!option) {
        warnings.push(
          `Developer "${id}" is selected but is not linked to any published project in ${city.name}.`
        );
      }
      return {
        developer: id,
        enabled: entry.enabled !== false,
        order: entry.order ?? 0,
        name: option?.name || 'Unknown developer',
        slug: option?.slug || '',
        logo: option?.logo || '',
        projectCount: option?.projectCount || 0,
        available: Boolean(option),
      };
    });

  const topSearches = [...(configDoc.topSearches || [])]
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((entry) => ({
      label: entry.label,
      filters: entry.filters || {},
      enabled: entry.enabled !== false,
      order: entry.order ?? 0,
    }));

  return {
    config: {
      locations,
      statuses,
      propertyTypes,
      priceRanges,
      featuredDevelopers,
      topSearches,
    },
    warnings,
  };
}

async function buildAdminResponse(city, configDoc, ctx) {
  const { config, warnings } = serializeAdminConfig(city, configDoc, ctx);
  return {
    city: {
      _id: city._id,
      name: city.name,
      slug: city.slug,
      state: city.state || '',
      country: city.country || 'India',
      description: city.description || '',
      shortDescription: city.shortDescription || '',
      status: city.status,
      publicPath: `/cities/${city.slug}`,
    },
    exists: Boolean(configDoc),
    config,
    options: ctx.options,
    warnings,
  };
}

/**
 * Admin: Get City Page configuration, supported options and live counts
 * GET /api/v1/admin/cities/:id/page-config
 */
export const adminGetCityPageConfig = asyncHandler(async (req, res, next) => {
  const city = await loadCity(req.params.id);
  const ctx = await buildAdminContext(city);
  const configDoc = await CityPageConfig.findOne({ city: city._id }).lean();
  const data = await buildAdminResponse(city, configDoc, ctx);
  res.status(200).json({ success: true, data });
});

/**
 * Admin: Create or update City Page configuration
 * PUT /api/v1/admin/cities/:id/page-config
 */
export const adminUpdateCityPageConfig = asyncHandler(async (req, res, next) => {
  const city = await loadCity(req.params.id);

  const parsed = cityPageConfigSchema.safeParse(req.body);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((e) => `${e.path.join('.')}: ${e.message}`).join(', ');
    return next(new AppError(msg, 400));
  }

  const ctx = await buildAdminContext(city);
  const { insights, options } = ctx;
  const payload = parsed.data;

  // ── Locations ──────────────────────────────────────────────────────────
  const locationOptionMap = new Map(
    options.locations.map((item) => [normalizeKey(item.name), item.name])
  );
  const seenLocations = new Set();
  const locations = payload.locations.map((entry, index) => {
    const key = normalizeKey(entry.name);
    const canonical = locationOptionMap.get(key);
    if (!canonical) {
      throw new AppError(`Location "${entry.name.trim()}" is not available for ${city.name}.`, 400);
    }
    if (seenLocations.has(key)) {
      throw new AppError(`Location "${canonical}" is selected more than once.`, 400);
    }
    seenLocations.add(key);
    return { name: canonical, enabled: entry.enabled !== false, order: index };
  });

  // ── Statuses ───────────────────────────────────────────────────────────
  const statusKeySet = new Set(STATUS_FILTERS.map((item) => item.key));
  const seenStatuses = new Set();
  const statuses = payload.statuses.map((entry, index) => {
    if (!statusKeySet.has(entry.key)) {
      throw new AppError(`Status "${entry.key}" is not supported.`, 400);
    }
    if (seenStatuses.has(entry.key)) {
      throw new AppError(`Status "${entry.key}" is selected more than once.`, 400);
    }
    seenStatuses.add(entry.key);
    return { key: entry.key, enabled: entry.enabled !== false, order: index };
  });

  // ── Property Types ─────────────────────────────────────────────────────
  const typeKeySet = new Set(PROPERTY_TYPE_FILTERS.map((item) => item.key));
  const seenTypes = new Set();
  const propertyTypes = payload.propertyTypes.map((entry, index) => {
    if (!typeKeySet.has(entry.key)) {
      throw new AppError(`Property type "${entry.key}" is not supported.`, 400);
    }
    if (seenTypes.has(entry.key)) {
      throw new AppError(`Property type "${entry.key}" is selected more than once.`, 400);
    }
    seenTypes.add(entry.key);
    return { key: entry.key, enabled: entry.enabled !== false, order: index };
  });

  // ── Price Ranges ───────────────────────────────────────────────────────
  const seenRangeLabels = new Set();
  const priceRanges = payload.priceRanges.map((entry, index) => {
    const label = entry.label.trim();
    if (!label) throw new AppError('Price range label is required.', 400);
    if (label.length > 60) throw new AppError('Price range label cannot exceed 60 characters.', 400);
    const labelKey = label.toLowerCase();
    if (seenRangeLabels.has(labelKey)) {
      throw new AppError(`Price range label "${label}" is used more than once.`, 400);
    }
    seenRangeLabels.add(labelKey);

    const min = Number(entry.min);
    const max = entry.max === null || entry.max === undefined ? null : Number(entry.max);
    if (!Number.isFinite(min) || min < 0) {
      throw new AppError(`Price range "${label}" needs a valid minimum price.`, 400);
    }
    if (max !== null && (!Number.isFinite(max) || max <= min)) {
      throw new AppError(`Price range "${label}" maximum must be greater than its minimum.`, 400);
    }
    return { label, min, max, enabled: entry.enabled !== false, order: index };
  });

  const enabledRanges = priceRanges
    .filter((range) => range.enabled)
    .sort((a, b) => a.min - b.min);
  for (let i = 1; i < enabledRanges.length; i += 1) {
    const previous = enabledRanges[i - 1];
    const current = enabledRanges[i];
    if (previous.max === null) {
      throw new AppError(
        `Price range "${previous.label}" is open-ended and overlaps "${current.label}".`,
        400
      );
    }
    if (previous.max > current.min) {
      throw new AppError(
        `Price ranges "${previous.label}" and "${current.label}" overlap.`,
        400
      );
    }
  }

  // ── Featured Developers ────────────────────────────────────────────────
  const developerOptionMap = new Map(options.developers.map((item) => [item._id, item]));
  const seenDevelopers = new Set();
  const featuredDevelopers = payload.featuredDevelopers.map((entry, index) => {
    const option = developerOptionMap.get(entry.developer);
    if (!option) {
      throw new AppError(
        `Developer "${entry.developer}" is not linked to any published project in ${city.name}.`,
        400
      );
    }
    if (seenDevelopers.has(option._id)) {
      throw new AppError(`Developer "${option.name}" is selected more than once.`, 400);
    }
    seenDevelopers.add(option._id);
    return {
      developer: new mongoose.Types.ObjectId(option._id),
      enabled: entry.enabled !== false,
      order: index,
    };
  });

  // ── Top Property Searches ──────────────────────────────────────────────
  const locationKeyMap = new Map(
    options.locations.map((item) => [normalizeKey(item.name), item.name])
  );
  const searchStatusMap = new Map(SEARCH_STATUS_OPTIONS.map((v) => [v.toLowerCase(), v]));
  const searchTypeMap = new Map(SEARCH_PROPERTY_TYPES.map((v) => [v.toLowerCase(), v]));
  const searchBudgetMap = new Map(SEARCH_BUDGET_OPTIONS.map((v) => [normalizeKey(v), v]));
  const unitConfigMap = new Map(SEARCH_UNIT_CONFIG_OPTIONS.map((v) => [v.toLowerCase(), v]));
  const categoryMap = new Map(options.searchFilters.categories.map((v) => [v.toLowerCase(), v]));
  const cityDeveloperMap = new Map(options.developers.map((d) => [d.name.toLowerCase(), d.name]));
  const allowedFilterKeys = new Set(SEARCH_FILTER_KEYS);

  const topSearches = payload.topSearches.map((entry, index) => {
    const label = entry.label.trim();
    if (!label) throw new AppError('Top search title is required.', 400);
    if (label.length > 120) {
      throw new AppError('Top search title cannot exceed 120 characters.', 400);
    }

    const rawFilters = entry.filters || {};
    const filters = { city: city.name };

    Object.entries(rawFilters).forEach(([key, value]) => {
      if (!allowedFilterKeys.has(key)) {
        throw new AppError(`Search "${label}" uses an unsupported filter "${key}".`, 400);
      }
      if (key === 'city') return;
      if (value === null || value === undefined) return;
      const text = typeof value === 'string' ? value.trim() : String(value);
      if (!text) return;

      if (key === 'q') {
        const canonical = locationKeyMap.get(normalizeKey(text));
        if (!canonical) {
          throw new AppError(
            `Search "${label}": location "${text}" is not available for ${city.name}.`,
            400
          );
        }
        filters.q = canonical;
      } else if (key === 'status') {
        const canonical = searchStatusMap.get(text.toLowerCase());
        if (!canonical) {
          throw new AppError(`Search "${label}": status "${text}" is not supported.`, 400);
        }
        filters.status = canonical;
      } else if (key === 'propertyType') {
        const canonical = searchTypeMap.get(text.toLowerCase());
        if (!canonical) {
          throw new AppError(`Search "${label}": property type "${text}" is not supported.`, 400);
        }
        filters.propertyType = canonical;
      } else if (key === 'budget') {
        const canonical = searchBudgetMap.get(normalizeKey(text));
        if (!canonical) {
          throw new AppError(`Search "${label}": budget "${text}" is not supported.`, 400);
        }
        filters.budget = canonical;
      } else if (key === 'developer') {
        const canonical = cityDeveloperMap.get(text.toLowerCase());
        if (!canonical) {
          throw new AppError(
            `Search "${label}": developer "${text}" is not linked to ${city.name}.`,
            400
          );
        }
        filters.developer = canonical;
      } else if (key === 'unitConfig') {
        const canonical = unitConfigMap.get(text.toLowerCase());
        if (!canonical) {
          throw new AppError(`Search "${label}": configuration "${text}" is not supported.`, 400);
        }
        filters.unitConfig = canonical;
      } else if (key === 'category') {
        const canonical = categoryMap.get(text.toLowerCase());
        if (!canonical) {
          throw new AppError(`Search "${label}": category "${text}" is not supported.`, 400);
        }
        filters.category = canonical;
      } else if (key === 'minPrice' || key === 'maxPrice') {
        const num = Number(text);
        if (!Number.isFinite(num) || num < 0) {
          throw new AppError(`Search "${label}": "${key}" must be a valid positive number.`, 400);
        }
        filters[key] = num;
      }
    });

    if (filters.budget && (filters.minPrice !== undefined || filters.maxPrice !== undefined)) {
      throw new AppError(
        `Search "${label}" cannot use both a budget label and a custom price range.`,
        400
      );
    }
    if (
      filters.minPrice !== undefined &&
      filters.maxPrice !== undefined &&
      filters.maxPrice <= filters.minPrice
    ) {
      throw new AppError(
        `Search "${label}": maximum price must be greater than minimum price.`,
        400
      );
    }

    return { label, filters, enabled: entry.enabled !== false, order: index };
  });

  const saved = await CityPageConfig.findOneAndUpdate(
    { city: city._id },
    {
      $set: {
        city: city._id,
        locations,
        statuses,
        propertyTypes,
        priceRanges,
        featuredDevelopers,
        topSearches,
        updatedBy: req.user?._id || null,
      },
    },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
  ).lean();

  const data = await buildAdminResponse(city, saved, { ...ctx, insights: insights });
  res.status(200).json({
    success: true,
    message: `City Page configuration for "${city.name}" saved successfully.`,
    data,
  });
});

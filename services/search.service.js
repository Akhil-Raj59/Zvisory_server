import Project from '../models/project.model.js';
import City from '../models/city.model.js';
import Locality from '../models/locality.model.js';
import Developer from '../models/developer.model.js';
import { CITY_ALIASES, SYNONYMS, QUERY_STOPWORDS } from '../config/searchAliases.js';

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const PROJECT_SEARCH_INDEX = process.env.ATLAS_SEARCH_PROJECT_INDEX || 'projects_search';
const ATLAS_CHECK_TTL_MS = 30 * 1000;
const ATLAS_READY_TTL_MS = 5 * 60 * 1000;
const REF_CACHE_TTL_MS = 60 * 1000;
const SUGGEST_CACHE_TTL_MS = 30 * 1000;
const SUGGEST_CACHE_MAX = 500;
const MAX_TEXT_CANDIDATES = 500;

const PROJECT_TEXT_PATHS = [
  'title',
  'developer',
  'city',
  'location',
  'keywords',
  'secondaryKeywords',
  'categories',
  'propertyType',
  'unitConfigurations',
  'launchStatus',
  'slug',
];
const PROJECT_AUTOCOMPLETE_PATHS = ['title', 'developer', 'city', 'location'];

const PROJECT_POPULATE = [
  { path: 'cityId', select: 'name slug state' },
  { path: 'localityId', select: 'name slug' },
];

const LIST_STRIP_FIELDS = ['keywords', 'secondaryKeywords', 'seo', 'gtag', 'createdBy', 'updatedBy'];

// ---------------------------------------------------------------------------
// Text normalization and fuzzy matching
// ---------------------------------------------------------------------------

export function normalizeText(value = '') {
  return String(value)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let previous = new Array(b.length + 1);
  let current = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) previous[j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    current[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
    }
    [previous, current] = [current, previous];
  }
  return previous[b.length];
}

function maxEditsFor(length) {
  if (length >= 8) return 2;
  if (length >= 5) return 1;
  return 0;
}

function uniqueStrings(list) {
  return Array.from(new Set(list.filter(Boolean)));
}

function expandTokenVariants(token) {
  const variants = [token];
  const canonical = CITY_ALIASES[token];
  if (canonical) {
    const normalized = normalizeText(canonical);
    variants.push(normalized);
    normalized.split(' ').forEach((part) => variants.push(part));
  }
  const synonyms = SYNONYMS[token];
  if (synonyms) {
    synonyms.forEach((synonym) => {
      const normalized = normalizeText(synonym);
      variants.push(normalized);
      normalized.split(' ').forEach((part) => variants.push(part));
    });
  }
  return uniqueStrings(variants);
}

/**
 * Parse a raw query into alias-expanded term groups plus a BHK hint.
 * Multi-word queries become AND-ed term groups.
 */
export function parseSearchQuery(raw) {
  const original = String(raw || '').trim();
  const normalized = normalizeText(original);
  let bhk = null;
  let text = normalized;

  const bhkMatch = original.match(/\b(\d+)\s*(\+)?\s*bhk\b/i);
  if (bhkMatch) {
    bhk = `${bhkMatch[1]}${bhkMatch[2] ? '+' : ''} BHK`;
    text = normalized
      .replace(new RegExp(`\\b${bhkMatch[1]}\\s*bhk\\b`, 'i'), ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  const groups = [];
  if (text) {
    const phraseAlias = CITY_ALIASES[text];
    if (phraseAlias) {
      const canonical = normalizeText(phraseAlias);
      groups.push({
        original: text,
        variants: uniqueStrings([canonical, text]),
      });
    } else {
      const seen = new Set();
      for (const token of text.split(' ').filter(Boolean)) {
        if (QUERY_STOPWORDS.has(token)) continue;
        if (seen.has(token)) continue;
        seen.add(token);
        groups.push({ original: token, variants: expandTokenVariants(token) });
      }
    }
  }

  return {
    raw: original,
    normalized,
    tokens: groups.map((group) => group.original),
    groups,
    bhk,
  };
}

/**
 * Score one term against a normalized target. Higher means a better match:
 * exact > prefix > token exact > token prefix > substring > fuzzy typo.
 */
function matchScore(term, target) {
  if (!term || !target) return 0;
  if (target === term) return 100;
  if (target.startsWith(term)) return 85;

  const tokens = target.split(' ');
  if (tokens.includes(term)) return 80;
  if (tokens.some((token) => token.startsWith(term))) return 65;
  if (target.includes(term)) return 50;

  const maxEdits = maxEditsFor(term.length);
  if (maxEdits > 0) {
    let best = 0;
    for (const token of tokens) {
      if (Math.abs(token.length - term.length) > maxEdits) continue;
      const distance = levenshtein(term, token);
      if (distance <= maxEdits) {
        best = Math.max(best, 30 - distance * 8);
      }
    }
    return best;
  }
  return 0;
}

function scoreGroupsAgainstTarget(groups, target) {
  if (!groups.length || !target) return 0;
  let total = 0;
  for (const group of groups) {
    let best = 0;
    for (const variant of group.variants) {
      best = Math.max(best, matchScore(variant, target));
    }
    if (best === 0) return 0;
    total += best;
  }
  const canonicalPhrase = groups.map((group) => group.variants[0]).join(' ');
  if (target === canonicalPhrase) total += 200;
  else if (target.startsWith(canonicalPhrase)) total += 80;
  else if (target.includes(canonicalPhrase)) total += 30;
  return total;
}

// ---------------------------------------------------------------------------
// BHK helpers
// ---------------------------------------------------------------------------

export function bhkQueryCondition(bhk) {
  if (!bhk) return null;
  const text = String(bhk).trim();
  if (/4\s*\+/i.test(text)) {
    return { $elemMatch: { $regex: /(4\+|5|6|Sky Villas)/i } };
  }
  const digitMatch = text.match(/(\d+)/);
  if (!digitMatch) {
    return { $elemMatch: { $regex: new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') } };
  }
  const digit = digitMatch[1];
  return {
    $elemMatch: { $regex: new RegExp(`(^|\\b|&\\s*)${digit}(\\s*BHK|\\b|$)`, 'i') },
  };
}

export function applyBhkFilter(query, bhk) {
  const condition = bhkQueryCondition(bhk);
  if (!condition || !query) return;
  if (query.unitConfigurations) {
    query.$and = query.$and || [];
    query.$and.push({ unitConfigurations: condition });
  } else {
    query.unitConfigurations = condition;
  }
}

function projectHasBhk(doc, bhk) {
  if (!bhk) return true;
  const configs = Array.isArray(doc.unitConfigurations)
    ? doc.unitConfigurations
    : doc.unitConfigurations
      ? [doc.unitConfigurations]
      : [];
  if (!configs.length) return false;
  const condition = bhkQueryCondition(bhk);
  const regex = condition?.$elemMatch?.$regex;
  if (!regex) return true;
  return configs.some((config) => regex.test(String(config)));
}

// ---------------------------------------------------------------------------
// Project text scoring (shared by suggestions and MongoDB fallback)
// ---------------------------------------------------------------------------

const PROJECT_FIELD_WEIGHTS = [
  ['title', 10],
  ['developer', 6],
  ['city', 5],
  ['location', 4],
  ['locality', 4],
  ['slug', 3],
  ['keywords', 4],
  ['secondaryKeywords', 3],
  ['categories', 3],
  ['propertyType', 3],
  ['unitConfigurations', 2],
  ['launchStatus', 2],
];

function projectFieldText(doc, field) {
  const value = doc[field];
  if (Array.isArray(value)) return value.filter(Boolean).join(' ');
  if (field === 'locality') {
    if (doc.localityId && typeof doc.localityId === 'object' && doc.localityId.name) {
      return doc.localityId.name;
    }
    if (typeof value === 'string') return value;
    return '';
  }
  return value ? String(value) : '';
}

export function scoreProject(doc, parsed) {
  if (!doc || !parsed) return 0;
  if (parsed.bhk && !projectHasBhk(doc, parsed.bhk)) return 0;
  if (!parsed.groups.length) return parsed.bhk ? 1 : 0;

  let total = 0;
  for (const group of parsed.groups) {
    let best = 0;
    for (const [field, weight] of PROJECT_FIELD_WEIGHTS) {
      const target = normalizeText(projectFieldText(doc, field));
      if (!target) continue;
      for (const variant of group.variants) {
        best = Math.max(best, matchScore(variant, target) * weight);
      }
    }
    if (best === 0) return 0;
    total += best;
  }

  const canonicalPhrase = parsed.groups.map((group) => group.variants[0]).join(' ');
  const title = normalizeText(doc.title);
  const developer = normalizeText(doc.developer);
  const city = normalizeText(doc.city);
  if (title && (title === canonicalPhrase || title === parsed.normalized)) total += 500;
  else if (title && title.startsWith(canonicalPhrase)) total += 150;
  if (developer && (developer === canonicalPhrase || developer === parsed.normalized)) total += 250;
  if (city && (city === canonicalPhrase || city === parsed.normalized)) total += 100;

  return total;
}

// ---------------------------------------------------------------------------
// Atlas Search availability and pipelines
// ---------------------------------------------------------------------------

let atlasState = { ready: false, checkedAt: 0, reason: '' };

export async function isAtlasSearchReady(force = false) {
  const ttl = atlasState.ready ? ATLAS_READY_TTL_MS : ATLAS_CHECK_TTL_MS;
  if (!force && Date.now() - atlasState.checkedAt < ttl) {
    return atlasState.ready;
  }
  try {
    const indexes = await Project.collection.aggregate([{ $listSearchIndexes: {} }]).toArray();
    const index = indexes.find((item) => item.name === PROJECT_SEARCH_INDEX);
    const ready = Boolean(
      index &&
        (index.queryable === true ||
          String(index.status || '').toUpperCase() === 'READY' ||
          String(index.status || '').toUpperCase() === 'ACTIVE')
    );
    atlasState = {
      ready,
      checkedAt: Date.now(),
      reason: index ? `index status: ${index.status || 'unknown'}` : 'index not found',
    };
    return ready;
  } catch (error) {
    atlasState = {
      ready: false,
      checkedAt: Date.now(),
      reason: error instanceof Error ? error.message : 'Atlas Search check failed',
    };
    return false;
  }
}

function markAtlasUnavailable(error) {
  atlasState = {
    ready: false,
    checkedAt: Date.now(),
    reason: error instanceof Error ? error.message : 'Atlas Search query failed',
  };
}

function atlasFuzzyOptions(term) {
  const maxEdits = maxEditsFor(String(term || '').length);
  if (maxEdits <= 0) return null;
  return { maxEdits, prefixLength: 1, maxExpansions: 50 };
}

function buildAtlasProjectQuery(parsed) {
  const must = parsed.groups.map((group) => {
    const should = [];
    for (const variant of group.variants) {
      const fuzzy = atlasFuzzyOptions(variant);
      should.push({
        text: {
          query: variant,
          path: PROJECT_TEXT_PATHS,
          ...(fuzzy ? { fuzzy } : {}),
        },
      });
      for (const path of PROJECT_AUTOCOMPLETE_PATHS) {
        should.push({
          autocomplete: {
            query: variant,
            path,
          },
        });
      }
    }
    return { compound: { should, minimumShouldMatch: 1 } };
  });
  return { compound: { must } };
}

function stripListFields(doc) {
  for (const field of LIST_STRIP_FIELDS) delete doc[field];
  return doc;
}

function compareDocs(a, b, sortOption) {
  for (const [key, direction] of Object.entries(sortOption || {})) {
    const av = a[key];
    const bv = b[key];
    if (av === bv) continue;
    if (av === null || av === undefined) return 1;
    if (bv === null || bv === undefined) return -1;
    if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * direction;
    if (key === 'createdAt' || key === 'updatedAt' || key === 'publishedAt') {
      return (new Date(av).getTime() - new Date(bv).getTime()) * direction;
    }
    return String(av).localeCompare(String(bv)) * direction;
  }
  return 0;
}

async function atlasSearchProjects({ parsed, structuralQuery, sortOption, explicitSort, page, limit }) {
  const sortStage =
    explicitSort && sortOption
      ? { $sort: sortOption }
      : { $sort: { searchScore: -1, createdAt: -1 } };

  const pipeline = [
    { $search: { index: PROJECT_SEARCH_INDEX, ...buildAtlasProjectQuery(parsed) } },
    { $match: structuralQuery },
    { $addFields: { searchScore: { $meta: 'searchScore' } } },
    {
      $facet: {
        data: [sortStage, { $limit: MAX_TEXT_CANDIDATES }],
        total: [{ $count: 'value' }],
      },
    },
  ];

  const [result] = await Project.aggregate(pipeline);
  const rawTotal = result?.total?.[0]?.value || 0;
  const scored = (result?.data || [])
    .map((doc) => ({ doc, score: scoreProject(doc, parsed) }))
    .filter((item) => item.score > 0);

  let docs;
  if (explicitSort) {
    // The pipeline is already sorted by the requested sort option.
    docs = scored.map((item) => item.doc);
  } else {
    docs = scored
      .sort(
        (a, b) =>
          b.score - a.score ||
          new Date(b.doc.createdAt || 0).getTime() - new Date(a.doc.createdAt || 0).getTime()
      )
      .map((item) => item.doc);
  }

  const total = rawTotal <= MAX_TEXT_CANDIDATES ? docs.length : rawTotal;
  const skip = (page - 1) * limit;
  const pageDocs = docs.slice(skip, skip + limit);
  const populated = await Project.populate(pageDocs, PROJECT_POPULATE);
  populated.forEach(stripListFields);
  return { docs: populated, total };
}

async function fallbackSearchProjects({ parsed, structuralQuery, sortOption, explicitSort, page, limit }) {
  const rawDocs = await Project.find(structuralQuery)
    .select('-seo -gtag -createdBy -updatedBy')
    .lean();

  const scored = [];
  for (const doc of rawDocs) {
    const score = scoreProject(doc, parsed);
    if (score > 0) scored.push({ doc, score });
  }

  let docs;
  if (explicitSort && sortOption) {
    docs = sortDocs(scored.map((item) => item.doc), sortOption);
  } else {
    docs = scored
      .sort(
        (a, b) =>
          b.score - a.score ||
          new Date(b.doc.createdAt || 0).getTime() - new Date(a.doc.createdAt || 0).getTime()
      )
      .map((item) => item.doc);
  }

  const total = docs.length;
  const skip = (page - 1) * limit;
  const pageDocs = docs.slice(skip, skip + limit);
  const populated = await Project.populate(pageDocs, PROJECT_POPULATE);
  populated.forEach(stripListFields);
  return { docs: populated, total };
}

function sortDocs(docs, sortOption) {
  return [...docs].sort((a, b) => compareDocs(a, b, sortOption));
}

/**
 * Full project text search. Uses Atlas Search when the index is ready,
 * otherwise uses the MongoDB scoring fallback.
 */
export async function searchProjectsByText({
  parsed,
  structuralQuery,
  sortOption,
  explicitSort = false,
  page = 1,
  limit = 12,
}) {
  if (!parsed || !parsed.groups.length) {
    return fallbackSearchProjects({ parsed, structuralQuery, sortOption, explicitSort, page, limit });
  }

  if (await isAtlasSearchReady()) {
    try {
      return await atlasSearchProjects({ parsed, structuralQuery, sortOption, explicitSort, page, limit });
    } catch (error) {
      markAtlasUnavailable(error);
      console.warn(
        '[search] Atlas Search query failed. Using MongoDB fallback:',
        error instanceof Error ? error.message : error
      );
    }
  }

  return fallbackSearchProjects({ parsed, structuralQuery, sortOption, explicitSort, page, limit });
}

// ---------------------------------------------------------------------------
// Suggestion endpoint helpers
// ---------------------------------------------------------------------------

const refCache = {
  cities: { data: null, expiresAt: 0 },
  localities: { data: null, expiresAt: 0 },
  developers: { data: null, expiresAt: 0 },
};

async function loadReferenceData() {
  const now = Date.now();
  const tasks = [];

  if (!refCache.cities.data || now >= refCache.cities.expiresAt) {
    tasks.push(
      City.find({ status: 'published' })
        .select('name slug state')
        .lean()
        .then((rows) => {
          refCache.cities = { data: rows, expiresAt: now + REF_CACHE_TTL_MS };
        })
    );
  }
  if (!refCache.localities.data || now >= refCache.localities.expiresAt) {
    tasks.push(
      Locality.find({ isActive: true })
        .select('name slug cityId')
        .sort({ name: 1 })
        .lean()
        .then((rows) => {
          refCache.localities = { data: rows, expiresAt: now + REF_CACHE_TTL_MS };
        })
    );
  }
  if (!refCache.developers.data || now >= refCache.developers.expiresAt) {
    tasks.push(
      Developer.find({ status: 'published' })
        .select('name slug logo headquarters')
        .sort({ name: 1 })
        .lean()
        .then((rows) => {
          refCache.developers = { data: rows, expiresAt: now + REF_CACHE_TTL_MS };
        })
    );
  }

  await Promise.all(tasks);
  return {
    cities: refCache.cities.data || [],
    localities: refCache.localities.data || [],
    developers: refCache.developers.data || [],
  };
}

function resolveCityFromRefs(cities, input) {
  if (!input) return null;
  const slugInput = String(input).toLowerCase().trim();
  const normalized = normalizeText(input);
  const canonical = normalizeText(CITY_ALIASES[normalized] || normalized);
  return (
    cities.find(
      (city) =>
        city.slug === slugInput ||
        normalizeText(city.name) === normalized ||
        normalizeText(city.name) === canonical
    ) || null
  );
}

function resolveQueryCityFromRefs(cities, parsed) {
  if (!parsed || !parsed.groups.length) return null;
  for (const group of parsed.groups) {
    for (const variant of group.variants) {
      const match = cities.find(
        (city) =>
          normalizeText(city.name) === variant || normalizeText(city.slug) === variant
      );
      if (match) return match;
    }
  }
  return null;
}

function scoreEntities(items, parsed, limit, getFields, mapItem, filterFn) {
  const scored = [];
  for (const item of items) {
    if (filterFn && !filterFn(item)) continue;
    let best = 0;
    for (const field of getFields(item)) {
      const target = normalizeText(field);
      if (!target) continue;
      best = Math.max(best, scoreGroupsAgainstTarget(parsed.groups, target));
    }
    if (best > 0) scored.push({ item, score: best });
  }
  scored.sort(
    (a, b) => b.score - a.score || String(a.item.name || '').localeCompare(String(b.item.name || ''))
  );

  const results = [];
  const seenSlugs = new Set();
  const seenNames = new Set();
  for (const { item } of scored) {
    const slug = String(item.slug || item._id || '');
    const nameKey = normalizeText(item.name || '');
    if (!slug || seenSlugs.has(slug) || seenNames.has(nameKey)) continue;
    seenSlugs.add(slug);
    seenNames.add(nameKey);
    results.push(mapItem(item));
    if (results.length >= limit) break;
  }
  return results;
}

function rankProjectSuggestions(docs, parsed, limit, cityDoc) {
  const scored = [];
  for (const doc of docs) {
    if (cityDoc && String(doc.cityId) !== String(cityDoc._id)) continue;
    const score = scoreProject(doc, parsed);
    if (score > 0) scored.push({ doc, score });
  }
  scored.sort(
    (a, b) =>
      b.score - a.score ||
      new Date(b.doc.createdAt || 0).getTime() - new Date(a.doc.createdAt || 0).getTime()
  );

  const results = [];
  const seenSlugs = new Set();
  const seenTitles = new Set();
  for (const { doc } of scored) {
    const slug = doc.slug || String(doc._id);
    const titleKey = normalizeText(doc.title || '');
    if (seenSlugs.has(slug) || seenTitles.has(titleKey)) continue;
    seenSlugs.add(slug);
    seenTitles.add(titleKey);
    const localityName =
      doc.localityId && typeof doc.localityId === 'object' && doc.localityId.name
        ? doc.localityId.name
        : doc.locality || '';
    results.push({
      id: String(doc._id),
      slug,
      title: doc.title || '',
      developer: doc.developer || '',
      city: doc.city || '',
      locality: localityName,
      location: doc.location || '',
      startingPrice: doc.startingPrice || 'Price On Request',
    });
    if (results.length >= limit) break;
  }
  return results;
}

async function suggestProjects(parsed, cityDoc, limit) {
  if (parsed.groups.length > 0 && (await isAtlasSearchReady())) {
    try {
      const match = { status: 'published' };
      if (cityDoc) match.cityId = cityDoc._id;
      applyBhkFilter(match, parsed.bhk);
      const pipeline = [
        { $search: { index: PROJECT_SEARCH_INDEX, ...buildAtlasProjectQuery(parsed) } },
        { $match: match },
        { $addFields: { searchScore: { $meta: 'searchScore' } } },
        { $sort: { searchScore: -1, createdAt: -1 } },
        { $limit: Math.max(limit * 5, 30) },
        {
          $project: {
            title: 1,
            slug: 1,
            developer: 1,
            city: 1,
            location: 1,
            keywords: 1,
            secondaryKeywords: 1,
            categories: 1,
            propertyType: 1,
            unitConfigurations: 1,
            launchStatus: 1,
            startingPrice: 1,
            priceNumeric: 1,
            cityId: 1,
            localityId: 1,
            createdAt: 1,
          },
        },
      ];
      const docs = await Project.aggregate(pipeline);
      return rankProjectSuggestions(docs, parsed, limit, cityDoc);
    } catch (error) {
      markAtlasUnavailable(error);
      console.warn(
        '[search] Atlas Search suggest query failed. Using MongoDB fallback:',
        error instanceof Error ? error.message : error
      );
    }
  }

  const query = { status: 'published' };
  if (cityDoc) query.cityId = cityDoc._id;
  applyBhkFilter(query, parsed.bhk);
  const docs = await Project.find(query)
    .select(
      'title slug developer city location keywords secondaryKeywords categories propertyType unitConfigurations launchStatus startingPrice priceNumeric cityId localityId createdAt'
    )
    .populate({ path: 'localityId', select: 'name slug' })
    .lean();
  return rankProjectSuggestions(docs, parsed, limit, cityDoc);
}

const emptySuggestions = () => ({ projects: [], cities: [], localities: [], developers: [] });

const suggestCache = new Map();
const suggestInFlight = new Map();

function readSuggestCache(key) {
  const entry = suggestCache.get(key);
  if (!entry) return null;
  if (Date.now() >= entry.expiresAt) {
    suggestCache.delete(key);
    return null;
  }
  return entry.value;
}

function writeSuggestCache(key, value) {
  if (suggestCache.size >= SUGGEST_CACHE_MAX) {
    const keysToDelete = Array.from(suggestCache.keys()).slice(0, Math.ceil(SUGGEST_CACHE_MAX / 5));
    keysToDelete.forEach((oldKey) => suggestCache.delete(oldKey));
  }
  suggestCache.set(key, { value, expiresAt: Date.now() + SUGGEST_CACHE_TTL_MS });
}

function buildSuggestCacheKey(parsed, city, limit) {
  const groupKeys = parsed.groups
    .map((group) => {
      const alias = CITY_ALIASES[group.original];
      return alias ? normalizeText(alias) : group.original;
    })
    .sort();
  const normalizedCity = normalizeText(city);
  const cityAlias = CITY_ALIASES[normalizedCity];
  const cityKey = normalizedCity ? (cityAlias ? normalizeText(cityAlias) : normalizedCity) : '';
  return `${groupKeys.join('|')}|bhk:${parsed.bhk || ''}|city:${cityKey}|limit:${limit}`;
}

export async function getSuggestions({ query = '', city = '', limit = 5 } = {}) {
  const rawQuery = String(query || '').trim();
  const safeLimit = Math.min(10, Math.max(1, Number.parseInt(limit, 10) || 5));
  if (rawQuery.length < 2) return emptySuggestions();

  const parsed = parseSearchQuery(rawQuery);
  if (!parsed.groups.length && !parsed.bhk) return emptySuggestions();

  const cacheKey = buildSuggestCacheKey(parsed, city, safeLimit);
  const cached = readSuggestCache(cacheKey);
  if (cached) return cached;
  if (suggestInFlight.has(cacheKey)) return suggestInFlight.get(cacheKey);

  const promise = (async () => {
    const refs = await loadReferenceData();
    const contextCityDoc = city ? resolveCityFromRefs(refs.cities, city) : null;
    // A query that explicitly names a city (or alias) takes precedence over
    // the page's city context so cross-city searches still return suggestions.
    const queryCityDoc = resolveQueryCityFromRefs(refs.cities, parsed);
    const cityDoc = queryCityDoc || contextCityDoc;
    const cityNotFound = Boolean(city) && !contextCityDoc && !queryCityDoc;
    const cityById = new Map(refs.cities.map((item) => [String(item._id), item]));
    let providerFailed = false;
    const runProvider = async (fn, fallback) => {
      try {
        return await fn();
      } catch (error) {
        providerFailed = true;
        console.error(
          '[search] suggestion provider failed:',
          error instanceof Error ? error.message : error
        );
        return fallback;
      }
    };

    const [projects, cities, localities, developers] = await Promise.all([
      runProvider(
        () => (cityNotFound ? Promise.resolve([]) : suggestProjects(parsed, cityDoc, safeLimit)),
        []
      ),
      runProvider(
        () =>
          Promise.resolve(
            scoreEntities(
              refs.cities,
              parsed,
              safeLimit,
              (item) => [item.name, item.slug, item.state],
              (item) => ({
                id: String(item._id),
                slug: item.slug || '',
                name: item.name || '',
                state: item.state || '',
              })
            )
          ),
        []
      ),
      runProvider(
        () =>
          Promise.resolve(
            scoreEntities(
              refs.localities,
              parsed,
              safeLimit,
              (item) => [item.name, item.slug],
              (item) => {
                const parent = cityById.get(String(item.cityId));
                return {
                  id: String(item._id),
                  slug: item.slug || '',
                  name: item.name || '',
                  cityName: parent?.name || '',
                  citySlug: parent?.slug || '',
                };
              },
              (item) => {
                const parent = cityById.get(String(item.cityId));
                if (!parent) return false;
                if (cityNotFound) return false;
                if (cityDoc) return String(item.cityId) === String(cityDoc._id);
                return true;
              }
            )
          ),
        []
      ),
      runProvider(
        () =>
          Promise.resolve(
            scoreEntities(
              refs.developers,
              parsed,
              safeLimit,
              (item) => [item.name, item.slug, item.headquarters],
              (item) => ({
                id: String(item._id),
                slug: item.slug || '',
                name: item.name || '',
                logo: item.logo || '',
              })
            )
          ),
        []
      ),
    ]);

    // Avoid returning a locality with the same name as an already suggested city.
    const suggestedCityNames = new Set(cities.map((item) => normalizeText(item.name)));
    const uniqueLocalities = localities.filter(
      (item) => !suggestedCityNames.has(normalizeText(item.name))
    );

    const result = { projects, cities, localities: uniqueLocalities, developers };
    if (!providerFailed) writeSuggestCache(cacheKey, result);
    return result;
  })();

  suggestInFlight.set(cacheKey, promise);
  try {
    return await promise;
  } finally {
    suggestInFlight.delete(cacheKey);
  }
}

/**
 * Warm Atlas readiness and reference data after server startup so the first
 * suggestion/search request does not pay the one-time Atlas check cost.
 */
export async function warmSearchCaches() {
  await Promise.allSettled([isAtlasSearchReady(true), loadReferenceData()]);
}

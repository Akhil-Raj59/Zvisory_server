import mongoose from 'mongoose';
import City from '../models/city.model.js';
import Locality from '../models/locality.model.js';
import Project from '../models/project.model.js';
import AppError from '../utils/appError.js';

export const slugify = (text = '') =>
  String(text)
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w-]+/g, '')
    .replace(/--+/g, '-')
    .replace(/^-+/, '')
    .replace(/-+$/, '');

export const escapeRegex = (value = '') => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function isValidObjectId(value) {
  return Boolean(value) && mongoose.Types.ObjectId.isValid(String(value));
}

export async function findCity(idOrSlug) {
  if (!idOrSlug) return null;
  const raw = String(idOrSlug).trim();
  return City.findOne(
    isValidObjectId(raw)
      ? { _id: raw }
      : {
          $or: [
            { slug: raw.toLowerCase() },
            { name: new RegExp(`^${escapeRegex(raw)}$`, 'i') },
          ],
        }
  ).lean();
}

export async function findLocality(idOrSlug, cityId = null) {
  if (!idOrSlug) return null;
  const raw = String(idOrSlug).trim();
  const filter = isValidObjectId(raw)
    ? { _id: raw }
    : {
        $or: [
          { slug: raw.toLowerCase() },
          { name: new RegExp(`^${escapeRegex(raw)}$`, 'i') },
        ],
        ...(cityId ? { cityId } : {}),
      };
  return Locality.findOne(filter).lean();
}

/**
 * Resolve and validate the City -> Locality project hierarchy. The selected
 * locality must belong to the selected city and both records must exist.
 */
export async function validateProjectHierarchy(input = {}) {
  const { cityId, localityId } = input;

  if (!isValidObjectId(cityId)) throw new AppError('A valid city must be selected.', 400);
  if (!isValidObjectId(localityId)) throw new AppError('A valid locality must be selected.', 400);

  const [city, locality] = await Promise.all([
    City.findById(cityId).lean(),
    Locality.findById(localityId).lean(),
  ]);

  if (!city) throw new AppError('Selected city does not exist.', 400);
  if (!locality) throw new AppError('Selected locality does not exist.', 400);

  if (String(locality.cityId) !== String(city._id)) {
    throw new AppError('Selected locality does not belong to the selected city.', 400);
  }
  if (locality.isActive === false) {
    throw new AppError(`Locality "${locality.name}" is inactive.`, 400);
  }

  return { city, locality };
}

export function buildLocationStrings(city, locality) {
  return {
    city: city.name,
    location: `${locality.name}, ${city.name}`,
  };
}

/**
 * Serialize a populated/lean Project for API responses. Adds readable hierarchy
 * names that the current frontend expects.
 */
export function serializeProject(doc) {
  if (!doc) return doc;
  const plain = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  const localityDoc = plain.localityId && typeof plain.localityId === 'object' ? plain.localityId : null;
  const cityDoc = plain.cityId && typeof plain.cityId === 'object' ? plain.cityId : null;

  plain.locality = localityDoc?.name || plain.locality || '';
  plain.localityName = localityDoc?.name || plain.localityName || '';
  plain.localitySlug = localityDoc?.slug || plain.localitySlug || '';
  plain.cityName = cityDoc?.name || plain.city || '';
  // Keep reference ids as plain strings so forms and clients get stable values.
  if (cityDoc?._id) plain.cityId = String(cityDoc._id);
  if (localityDoc?._id) plain.localityId = String(localityDoc._id);
  return plain;
}

/**
 * Find hierarchy ids whose names match a free-text search term.
 */
export async function resolveHierarchySearchIds(term) {
  const text = String(term || '').trim();
  if (!text) return { cityIds: [], localityIds: [] };
  const regex = new RegExp(escapeRegex(text), 'i');
  const [cities, localities] = await Promise.all([
    City.find({ $or: [{ name: regex }, { slug: regex }] }).select('_id').lean(),
    Locality.find({ $or: [{ name: regex }, { slug: regex }] }).select('_id').lean(),
  ]);
  return {
    cityIds: cities.map((c) => c._id),
    localityIds: localities.map((l) => l._id),
  };
}

/**
 * Full active hierarchy for admin dependent dropdowns, including live project
 * counts for each locality. One query per level.
 */
export async function getHierarchyTree({ includeInactive = false } = {}) {
  const [cities, localities, localityCounts] = await Promise.all([
    City.find({}).select('_id name slug state status isFeatured').sort({ name: 1 }).lean(),
    Locality.find({})
      .select('_id name slug cityId isFeatured displayOrder isActive')
      .sort({ displayOrder: 1, name: 1 })
      .lean(),
    Project.aggregate([{ $group: { _id: '$localityId', count: { $sum: 1 } } }]),
  ]);

  const countMap = new Map(localityCounts.map((row) => [String(row._id), row.count]));

  const locByCity = new Map();
  localities.forEach((l) => {
    if (!includeInactive && l.isActive === false) return;
    const key = String(l.cityId);
    if (!locByCity.has(key)) locByCity.set(key, []);
    locByCity.get(key).push({
      ...l,
      cityId: String(l.cityId),
      projectCount: countMap.get(String(l._id)) || 0,
    });
  });

  return cities.map((c) => ({
    ...c,
    localities: locByCity.get(String(c._id)) || [],
  }));
}

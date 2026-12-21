import mongoose from 'mongoose';
import Locality from '../models/locality.model.js';
import Project from '../models/project.model.js';
import asyncHandler from '../middleware/asyncHandler.middleware.js';
import AppError from '../utils/appError.js';
import { slugify, escapeRegex, findCity } from '../services/locationHierarchy.service.js';
import { createLocalitySchema, updateLocalitySchema } from '../validations/locality.validation.js';

async function resolveCityFromInput(value) {
  if (!value) return null;
  const text = String(value).trim();
  if (mongoose.Types.ObjectId.isValid(text)) {
    return mongoose.models.City.findById(text).lean();
  }
  return findCity(text);
}

async function buildProjectCounts() {
  const rows = await Project.aggregate([
    { $group: { _id: '$localityId', count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r.count]));
}

/**
 * Admin: List localities with city info and live project counts
 * GET /api/v1/admin/localities?city=<cityId|slug>
 */
export const adminGetLocalities = asyncHandler(async (req, res, next) => {
  const { city, active, featured, search, sort = 'order' } = req.query;
  const query = {};

  if (city) {
    const cityDoc = await resolveCityFromInput(city);
    if (!cityDoc) return next(new AppError('City not found', 404));
    query.cityId = cityDoc._id;
  }
  if (active === 'true') query.isActive = true;
  if (active === 'false') query.isActive = false;
  if (featured === 'true') query.isFeatured = true;

  if (search && search.trim()) {
    const regex = new RegExp(escapeRegex(search.trim()), 'i');
    query.$or = [{ name: regex }, { slug: regex }];
  }

  const sortMap = {
    order: { displayOrder: 1, name: 1 },
    name_asc: { name: 1 },
    name_desc: { name: -1 },
    newest: { createdAt: -1 },
  };

  const [localities, counts] = await Promise.all([
    Locality.find(query).populate('cityId', 'name slug state').sort(sortMap[sort] || sortMap.order).lean(),
    buildProjectCounts(),
  ]);

  const data = localities.map((loc) => ({
    ...loc,
    cityId: loc.cityId ? String(loc.cityId._id || loc.cityId) : '',
    cityName: loc.cityId?.name || '',
    citySlug: loc.cityId?.slug || '',
    projectCount: counts.get(String(loc._id)) || 0,
  }));

  res.status(200).json({ success: true, count: data.length, data });
});

/**
 * Admin: Get one locality
 * GET /api/v1/admin/localities/:id
 */
export const adminGetLocalityById = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  const locality = await Locality.findById(id).populate('cityId', 'name slug state').lean();
  if (!locality) return next(new AppError('Locality not found', 404));
  const projectCount = await Project.countDocuments({ localityId: locality._id });
  res.status(200).json({
    success: true,
    data: {
      ...locality,
      cityId: String(locality.cityId?._id || locality.cityId || ''),
      cityName: locality.cityId?.name || '',
      citySlug: locality.cityId?.slug || '',
      projectCount,
    },
  });
});

/**
 * Admin: Create a locality under a City
 * POST /api/v1/admin/localities
 */
export const adminCreateLocality = asyncHandler(async (req, res, next) => {
  const parsed = createLocalitySchema.safeParse(req.body);
  if (!parsed.success) {
    return next(new AppError(parsed.error.issues.map((e) => `${e.path.join('.')}: ${e.message}`).join(', '), 400));
  }
  const data = parsed.data;
  const city = await resolveCityFromInput(data.cityId);
  if (!city) return next(new AppError('Selected city does not exist.', 400));

  const name = data.name.trim().replace(/\s+/g, ' ');
  const slug = (data.slug ? data.slug.trim().toLowerCase() : slugify(name)) || slugify(name);

  const duplicate = await Locality.findOne({
    cityId: city._id,
    $or: [{ slug }, { name: new RegExp(`^${escapeRegex(name)}$`, 'i') }],
  }).lean();
  if (duplicate) {
    if (duplicate.slug === slug) {
      return next(new AppError(`Locality slug "${slug}" already exists in ${city.name}.`, 409));
    }
    return next(new AppError(`Locality "${name}" already exists in ${city.name}.`, 409));
  }

  const locality = await Locality.create({
    name,
    slug,
    cityId: city._id,
    isFeatured: Boolean(data.isFeatured),
    displayOrder: Number(data.displayOrder) || 0,
    isActive: data.isActive !== false,
    image: (data.image || '').trim(),
    shortDescription: (data.shortDescription || '').trim(),
  });

  res.status(201).json({
    success: true,
    message: `Locality "${locality.name}" created successfully`,
    data: { ...locality.toObject(), cityId: String(city._id), cityName: city.name, citySlug: city.slug },
  });
});

/**
 * Admin: Update a locality
 * PUT /api/v1/admin/localities/:id
 */
export const adminUpdateLocality = asyncHandler(async (req, res, next) => {
  const parsed = updateLocalitySchema.safeParse(req.body);
  if (!parsed.success) {
    return next(new AppError(parsed.error.issues.map((e) => `${e.path.join('.')}: ${e.message}`).join(', '), 400));
  }
  const locality = await Locality.findById(req.params.id);
  if (!locality) return next(new AppError('Locality not found', 404));

  const data = parsed.data;

  if (data.cityId && String(data.cityId) !== String(locality.cityId)) {
    const projectCount = await Project.countDocuments({ localityId: locality._id });
    if (projectCount > 0) {
      return next(new AppError('Cannot move this locality to another city because it has projects.', 400));
    }
    const city = await resolveCityFromInput(data.cityId);
    if (!city) return next(new AppError('Selected city does not exist.', 400));
    locality.cityId = city._id;
  }

  let nextName = locality.name;
  if (data.name !== undefined) {
    nextName = data.name.trim().replace(/\s+/g, ' ');
    if (nextName.toLowerCase() !== locality.name.toLowerCase()) {
      const conflict = await Locality.findOne({
        _id: { $ne: locality._id },
        cityId: locality.cityId,
        name: new RegExp(`^${escapeRegex(nextName)}$`, 'i'),
      }).lean();
      if (conflict) return next(new AppError(`Locality "${nextName}" already exists in this city.`, 409));
    }
  }

  if (data.slug !== undefined && data.slug !== '') {
    const nextSlug = data.slug.trim().toLowerCase();
    if (nextSlug !== locality.slug) {
      const conflict = await Locality.findOne({ _id: { $ne: locality._id }, cityId: locality.cityId, slug: nextSlug }).lean();
      if (conflict) return next(new AppError(`Locality slug "${nextSlug}" already exists in this city.`, 409));
      locality.slug = nextSlug;
    }
  }

  locality.name = nextName;
  if (data.isFeatured !== undefined) locality.isFeatured = Boolean(data.isFeatured);
  if (data.displayOrder !== undefined) locality.displayOrder = Number(data.displayOrder) || 0;
  if (data.isActive !== undefined) locality.isActive = Boolean(data.isActive);
  if (data.image !== undefined) locality.image = data.image.trim();
  if (data.shortDescription !== undefined) locality.shortDescription = data.shortDescription.trim();

  await locality.save();
  const populated = await Locality.findById(locality._id).populate('cityId', 'name slug state').lean();

  res.status(200).json({
    success: true,
    message: `Locality "${locality.name}" updated successfully`,
    data: {
      ...populated,
      cityId: String(populated.cityId?._id || populated.cityId || ''),
      cityName: populated.cityId?.name || '',
      citySlug: populated.cityId?.slug || '',
    },
  });
});

/**
 * Admin: Delete a locality (only when it has no projects)
 * DELETE /api/v1/admin/localities/:id
 */
export const adminDeleteLocality = asyncHandler(async (req, res, next) => {
  const locality = await Locality.findById(req.params.id).lean();
  if (!locality) return next(new AppError('Locality not found', 404));

  const projectCount = await Project.countDocuments({ localityId: locality._id });
  if (projectCount > 0) {
    return next(
      new AppError(
        `Cannot delete locality "${locality.name}" because it has ${projectCount} project(s). Remove or reassign them first.`,
        400
      )
    );
  }

  await Locality.findByIdAndDelete(locality._id);
  res.status(200).json({ success: true, message: `Locality "${locality.name}" deleted successfully` });
});

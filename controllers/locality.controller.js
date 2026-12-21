import mongoose from 'mongoose';
import Locality from '../models/locality.model.js';
import Project from '../models/project.model.js';
import asyncHandler from '../middleware/asyncHandler.middleware.js';

async function resolveCityLookup(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  if (mongoose.Types.ObjectId.isValid(raw)) return mongoose.models.City.findById(raw).lean();
  return mongoose.models.City.findOne({
    $or: [
      { slug: raw.toLowerCase() },
      { name: new RegExp(`^${raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
    ],
  }).lean();
}

/**
 * Public: List active localities. Supports featured filter for the homepage.
 * GET /api/v1/localities?featured=true&city=hyderabad
 */
export const getPublicLocalities = asyncHandler(async (req, res) => {
  const { featured, city, limit } = req.query;
  const query = { isActive: true };

  if (featured === 'true' || featured === '1') query.isFeatured = true;

  if (city && String(city).trim()) {
    const cityDoc = await resolveCityLookup(city);
    if (!cityDoc) {
      return res.status(200).json({ success: true, count: 0, data: [] });
    }
    query.cityId = cityDoc._id;
  }

  const [localities, counts] = await Promise.all([
    Locality.find(query)
      .populate('cityId', 'name slug state status')
      .sort({ displayOrder: 1, name: 1 })
      .lean(),
    Project.aggregate([
      { $match: { status: 'published' } },
      { $group: { _id: '$localityId', count: { $sum: 1 }, minPrice: { $min: '$priceNumeric' } } },
    ]),
  ]);
  const countMap = new Map(counts.map((r) => [String(r._id), r]));

  let data = localities
    .filter((loc) => loc.cityId && loc.cityId.status !== 'archived')
    .map((loc) => {
      const stats = countMap.get(String(loc._id));
      const minPrice = stats?.minPrice > 0 ? `₹${(stats.minPrice / 10000000).toFixed(2)} Cr*` : '';
      return {
        _id: loc._id,
        id: loc.slug,
        name: loc.name,
        slug: loc.slug,
        image: loc.image || '',
        shortDescription: loc.shortDescription || '',
        isFeatured: Boolean(loc.isFeatured),
        displayOrder: loc.displayOrder || 0,
        isActive: loc.isActive !== false,
        cityId: loc.cityId ? String(loc.cityId._id || loc.cityId) : '',
        cityName: loc.cityId?.name || '',
        citySlug: loc.cityId?.slug || '',
        city: loc.cityId
          ? { _id: loc.cityId._id, name: loc.cityId.name, slug: loc.cityId.slug, state: loc.cityId.state || '' }
          : null,
        projectCount: stats?.count || 0,
        startingPrice: minPrice,
      };
    });

  if (limit) {
    const n = parseInt(limit, 10);
    if (!Number.isNaN(n) && n > 0) data = data.slice(0, n);
  }

  res.status(200).json({ success: true, count: data.length, data });
});

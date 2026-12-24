import asyncHandler from '../middleware/asyncHandler.middleware.js';
import AppError from '../utils/appError.js';
import { getSuggestions } from '../services/search.service.js';

const MAX_QUERY_LENGTH = 80;
const DEFAULT_LIMIT = 5;
const MAX_LIMIT = 10;

/**
 * Public: Search suggestions across projects, cities, localities and developers.
 * GET /api/v1/search/suggest?q=...&city=...&limit=...
 */
export const getSearchSuggestions = asyncHandler(async (req, res, next) => {
  const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  if (rawQuery.length > MAX_QUERY_LENGTH) {
    return next(new AppError(`Search query is too long. Maximum ${MAX_QUERY_LENGTH} characters.`, 400));
  }

  const parsedLimit = Number.parseInt(String(req.query.limit ?? ''), 10);
  const limit = Number.isFinite(parsedLimit)
    ? Math.min(MAX_LIMIT, Math.max(1, parsedLimit))
    : DEFAULT_LIMIT;

  const city = typeof req.query.city === 'string' ? req.query.city.trim() : '';

  const data = await getSuggestions({ query: rawQuery, city, limit });
  const count =
    data.projects.length + data.cities.length + data.localities.length + data.developers.length;

  res.status(200).json({
    success: true,
    query: rawQuery,
    count,
    data,
  });
});

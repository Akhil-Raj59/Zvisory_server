import Bank from '../models/bank.model.js';
import asyncHandler from '../middleware/asyncHandler.middleware.js';

/**
 * Public: List active banks sorted by display order
 * GET /api/v1/banks
 */
export const getPublicBanks = asyncHandler(async (_req, res) => {
  const banks = await Bank.find({ isActive: true })
    .sort({ order: 1, createdAt: 1 })
    .select('name logoUrl order isActive createdAt')
    .lean();

  const data = banks.map((bank) => ({
    _id: bank._id,
    id: String(bank._id),
    name: bank.name,
    logoUrl: bank.logoUrl || null,
    order: bank.order ?? 0,
    isActive: bank.isActive !== false,
    createdAt: bank.createdAt,
  }));

  res.status(200).json({
    success: true,
    count: data.length,
    data,
  });
});

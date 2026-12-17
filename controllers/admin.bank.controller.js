import mongoose from 'mongoose';
import Bank from '../models/bank.model.js';
import asyncHandler from '../middleware/asyncHandler.middleware.js';
import AppError from '../utils/appError.js';
import { uploadToCloudinary } from '../utils/cloudinary.js';

const normalizeLogoUrl = (value) => {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = String(value).trim();
  if (!trimmed) return null;
  if (!/^https?:\/\//i.test(trimmed)) {
    throw new AppError('logoUrl must be a valid http(s) URL', 400);
  }
  return trimmed;
};

const toBankResponse = (bank) => ({
  _id: bank._id,
  id: String(bank._id),
  name: bank.name,
  logoUrl: bank.logoUrl || null,
  order: bank.order ?? 0,
  isActive: bank.isActive !== false,
  createdAt: bank.createdAt,
  updatedAt: bank.updatedAt,
});

/**
 * Admin: List all banks sorted by order
 * GET /api/v1/admin/banks
 */
export const adminGetBanks = asyncHandler(async (_req, res) => {
  const banks = await Bank.find({}).sort({ order: 1, createdAt: 1 }).lean();
  res.status(200).json({
    success: true,
    count: banks.length,
    data: banks.map(toBankResponse),
  });
});

/**
 * Admin: Create a bank
 * POST /api/v1/admin/banks
 */
export const adminCreateBank = asyncHandler(async (req, res, next) => {
  const { name, logoUrl, order, isActive } = req.body || {};

  const cleanName = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
  if (!cleanName) {
    return next(new AppError('Bank name is required', 400));
  }

  const existing = await Bank.findOne({
    name: new RegExp(`^${cleanName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
  });
  if (existing) {
    return next(new AppError(`A bank named "${cleanName}" already exists`, 409));
  }

  let normalizedLogo;
  try {
    normalizedLogo = normalizeLogoUrl(logoUrl);
  } catch (err) {
    return next(err);
  }

  let nextOrder = 0;
  if (order !== undefined && order !== null && order !== '') {
    const parsed = Number(order);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return next(new AppError('order must be a non-negative number', 400));
    }
    nextOrder = Math.floor(parsed);
  } else {
    const last = await Bank.findOne({}).sort({ order: -1 }).select('order').lean();
    nextOrder = last && typeof last.order === 'number' ? last.order + 1 : 0;
  }

  const bank = await Bank.create({
    name: cleanName,
    logoUrl: normalizedLogo ?? null,
    order: nextOrder,
    isActive: isActive === undefined ? true : Boolean(isActive),
  });

  res.status(201).json({
    success: true,
    message: `Bank "${bank.name}" created successfully`,
    data: toBankResponse(bank),
  });
});

/**
 * Admin: Update a bank
 * PUT /api/v1/admin/banks/:id
 */
export const adminUpdateBank = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return next(new AppError('Invalid bank id', 400));
  }

  const bank = await Bank.findById(id);
  if (!bank) {
    return next(new AppError('Bank not found', 404));
  }

  const { name, logoUrl, order, isActive } = req.body || {};

  if (name !== undefined) {
    const cleanName = String(name).trim().replace(/\s+/g, ' ');
    if (!cleanName) {
      return next(new AppError('Bank name is required', 400));
    }
    if (cleanName.toLowerCase() !== bank.name.toLowerCase()) {
      const conflict = await Bank.findOne({
        _id: { $ne: bank._id },
        name: new RegExp(`^${cleanName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
      });
      if (conflict) {
        return next(new AppError(`A bank named "${cleanName}" already exists`, 409));
      }
    }
    bank.name = cleanName;
  }

  if (logoUrl !== undefined) {
    try {
      bank.logoUrl = normalizeLogoUrl(logoUrl);
    } catch (err) {
      return next(err);
    }
  }

  if (order !== undefined && order !== null && order !== '') {
    const parsed = Number(order);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return next(new AppError('order must be a non-negative number', 400));
    }
    bank.order = Math.floor(parsed);
  }

  if (isActive !== undefined) {
    bank.isActive = Boolean(isActive);
  }

  await bank.save();

  res.status(200).json({
    success: true,
    message: `Bank "${bank.name}" updated successfully`,
    data: toBankResponse(bank),
  });
});

/**
 * Admin: Enable / disable a bank
 * PATCH /api/v1/admin/banks/:id/status
 */
export const adminUpdateBankStatus = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return next(new AppError('Invalid bank id', 400));
  }

  const { isActive } = req.body || {};
  if (typeof isActive !== 'boolean') {
    return next(new AppError('isActive must be a boolean', 400));
  }

  const bank = await Bank.findByIdAndUpdate(id, { isActive }, { new: true });
  if (!bank) {
    return next(new AppError('Bank not found', 404));
  }

  res.status(200).json({
    success: true,
    message: `Bank "${bank.name}" ${isActive ? 'enabled' : 'disabled'}`,
    data: toBankResponse(bank),
  });
});

/**
 * Admin: Reorder banks
 * PUT /api/v1/admin/banks/reorder  { ids: [id1, id2, ...] }
 */
export const adminReorderBanks = asyncHandler(async (req, res, next) => {
  const { ids } = req.body || {};
  if (!Array.isArray(ids) || ids.length === 0) {
    return next(new AppError('ids array is required', 400));
  }
  if (ids.some((id) => !mongoose.Types.ObjectId.isValid(String(id)))) {
    return next(new AppError('One or more bank ids are invalid', 400));
  }

  await Bank.bulkWrite(
    ids.map((id, index) => ({
      updateOne: {
        filter: { _id: id },
        update: { $set: { order: index } },
      },
    }))
  );

  const banks = await Bank.find({}).sort({ order: 1, createdAt: 1 }).lean();
  res.status(200).json({
    success: true,
    message: 'Bank order updated successfully',
    data: banks.map(toBankResponse),
  });
});

/**
 * Admin: Delete a bank
 * DELETE /api/v1/admin/banks/:id
 */
export const adminDeleteBank = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return next(new AppError('Invalid bank id', 400));
  }

  const bank = await Bank.findByIdAndDelete(id);
  if (!bank) {
    return next(new AppError('Bank not found', 404));
  }

  res.status(200).json({
    success: true,
    message: `Bank "${bank.name}" deleted successfully`,
    data: { id: String(bank._id), name: bank.name },
  });
});

/**
 * Admin: Upload bank logo (PNG / SVG / WEBP, max 1MB)
 * POST /api/v1/admin/banks/upload-logo
 */
export const adminUploadBankLogo = asyncHandler(async (req, res, next) => {
  if (!req.file) {
    return next(new AppError('No file provided for upload', 400));
  }

  try {
    const result = await uploadToCloudinary(req.file.path, 'zvisory/banks');
    res.status(200).json({
      success: true,
      message: 'Bank logo uploaded successfully',
      data: {
        url: result.url,
        publicId: result.publicId,
        format: result.format,
        bytes: result.bytes,
        originalName: req.file.originalname,
      },
    });
  } catch (error) {
    return next(new AppError(`Upload failed: ${error.message}`, 500));
  }
});

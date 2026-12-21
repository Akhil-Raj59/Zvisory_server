import { seedProjectsFromSample } from '../services/sampleProjectSeed.service.js';
import Project from '../models/project.model.js';
import ProjectDetail from '../models/projectDetail.model.js';
import City from '../models/city.model.js';
import Developer from '../models/developer.model.js';
import Locality from '../models/locality.model.js';
import asyncHandler from '../middleware/asyncHandler.middleware.js';
import AppError from '../utils/appError.js';
import {
  validateProjectHierarchy,
  buildLocationStrings,
  serializeProject,
  resolveHierarchySearchIds,
  getHierarchyTree,
} from '../services/locationHierarchy.service.js';

const PROJECT_POPULATE = [
  { path: 'cityId', select: 'name slug state' },
  { path: 'localityId', select: 'name slug' },
];
import { uploadToCloudinary } from '../utils/cloudinary.js';
import {
  createProjectSchema,
  updateProjectSchema,
  updateStatusSchema,
} from '../validations/project.validation.js';

/**
 * Admin: Get paginated projects with status filtering (all, draft, published, archived)
 */
export const adminGetProjects = asyncHandler(async (req, res) => {
  const {
    status,
    search,
    city,
    locality,
    developer,
    sort = 'newest',
    page = 1,
    limit = 10,
  } = req.query;

  const query = {};

  // Status filter for admin
  if (status && status !== 'all') {
    query.status = status;
  }

  // Search filter (text + hierarchy names)
  const searchTerm = (search || '').trim();
  if (searchTerm) {
    const escapedTerm = searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escapedTerm, 'i');
    const hierarchyIds = await resolveHierarchySearchIds(searchTerm);
    query.$or = [
      { title: regex },
      { location: regex },
      { city: regex },
      { developer: regex },
      { slug: regex },
      { cityId: { $in: hierarchyIds.cityIds } },
      { localityId: { $in: hierarchyIds.localityIds } },
    ];
  }

  if (city && city !== 'All') {
    const cityDoc = /^[0-9a-fA-F]{24}$/.test(city.trim())
      ? await City.findById(city.trim()).select('_id').lean()
      : await City.findOne({
          $or: [
            { slug: city.trim().toLowerCase() },
            { name: new RegExp(`^${city.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
          ],
        })
          .select('_id')
          .lean();
    query.cityId = cityDoc ? cityDoc._id : null;
  }

  if (locality && locality !== 'All') {
    const localityText = locality.trim();
    const localityDoc = /^[0-9a-fA-F]{24}$/.test(localityText)
      ? await Locality.findById(localityText).select('_id cityId').lean()
      : await Locality.findOne({
          $or: [
            { slug: localityText.toLowerCase() },
            { name: new RegExp(`^${localityText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
          ],
        })
          .select('_id cityId')
          .lean();
    query.localityId = localityDoc ? localityDoc._id : null;
  }

  if (developer && developer !== 'All') {
    query.developer = { $regex: new RegExp(`^${developer.trim()}$`, 'i') };
  }

  const sortMap = {
    price_asc: { priceNumeric: 1 },
    price_desc: { priceNumeric: -1 },
    name_asc: { title: 1 },
    name_desc: { title: -1 },
    newest: { createdAt: -1 },
    oldest: { createdAt: 1 },
    updated: { updatedAt: -1 },
  };
  const sortOption = sortMap[sort] || sortMap.newest;

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
  const skip = (pageNum - 1) * limitNum;

  const [projectDocs, total, countsByStatus] = await Promise.all([
    Project.find(query)
      .populate(PROJECT_POPULATE)
      .sort(sortOption)
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Project.countDocuments(query),
    Project.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
  ]);

  const statusSummary = {
    all: 0,
    published: 0,
    draft: 0,
    archived: 0,
  };
  countsByStatus.forEach((item) => {
    if (item._id && statusSummary[item._id] !== undefined) {
      statusSummary[item._id] = item.count;
      statusSummary.all += item.count;
    }
  });
  const projects = projectDocs.map(serializeProject);

  res.status(200).json({
    success: true,
    count: projects.length,
    total,
    page: pageNum,
    totalPages: Math.ceil(total / limitNum) || 1,
    limit: limitNum,
    statusSummary,
    data: projects,
  });
});

/**
 * Admin: Get single project and full details by ID for editing
 */
export const adminGetProjectById = asyncHandler(async (req, res, next) => {
  const { id } = req.params;

  const projectDoc = await Project.findById(id).populate(PROJECT_POPULATE).lean();
  if (!projectDoc) {
    return next(new AppError('Project not found', 404));
  }
  const project = serializeProject(projectDoc);

  const details = await ProjectDetail.findOne({ projectId: project._id }).lean();

  res.status(200).json({
    success: true,
    data: {
      ...project,
      details: details || {},
    },
  });
});

/**
 * Admin: Create project and its details
 */
export const adminCreateProject = asyncHandler(async (req, res, next) => {
  const validation = createProjectSchema.safeParse(req.body);
  if (!validation.success) {
    const errorMsg = validation.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(', ');
    return next(new AppError(`Validation error: ${errorMsg}`, 400));
  }

  const { projectDetails, ...projectData } = validation.data;

  // Validate the City -> Locality hierarchy.
  const hierarchy = await validateProjectHierarchy(projectData);
  const locationStrings = buildLocationStrings(hierarchy.city, hierarchy.locality);

  // Check unique slug
  const existing = await Project.findOne({ slug: projectData.slug });
  if (existing) {
    return next(new AppError(`A project with slug "${projectData.slug}" already exists`, 409));
  }

  const createdBy = req.user?._id || null;
  const project = await Project.create({
    ...projectData,
    city: locationStrings.city,
    cityId: hierarchy.city._id,
    localityId: hierarchy.locality._id,
    location: (projectData.location || '').trim() || locationStrings.location,
    createdBy,
    updatedBy: createdBy,
    publishedAt: projectData.status === 'published' ? new Date() : null,
  });

  let createdDetails = null;
  if (projectDetails) {
    createdDetails = await ProjectDetail.create({
      ...projectDetails,
      projectId: project._id,
    });
  }

  // Update master counts (city must already exist; it was validated above)
  await City.findByIdAndUpdate(hierarchy.city._id, { $inc: { projectCount: 1 } });

  if (project.developer) {
    await Developer.findOneAndUpdate(
      { slug: project.developer.toLowerCase().replace(/[^a-z0-9]+/g, '-') },
      {
        $setOnInsert: {
          name: project.developer,
          slug: project.developer.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        },
        $inc: { projectCount: 1 },
      },
      { upsert: true, new: true }
    );
  }

  res.status(201).json({
    success: true,
    message: 'Project created successfully',
    data: {
      ...project.toObject(),
      details: createdDetails ? createdDetails.toObject() : null,
    },
  });
});

/**
 * Admin: Update project and its details
 */
export const adminUpdateProject = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  const validation = updateProjectSchema.safeParse(req.body);
  if (!validation.success) {
    const errorMsg = validation.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(', ');
    return next(new AppError(`Validation error: ${errorMsg}`, 400));
  }

  const project = await Project.findById(id);
  if (!project) {
    return next(new AppError('Project not found', 404));
  }

  const { projectDetails, ...projectData } = validation.data;

  // Slug uniqueness check if slug is being updated
  if (projectData.slug && projectData.slug !== project.slug) {
    const existing = await Project.findOne({ slug: projectData.slug, _id: { $ne: id } });
    if (existing) {
      return next(new AppError(`A project with slug "${projectData.slug}" already exists`, 409));
    }
  }

  // Validate the final hierarchy, merging incoming ids with existing values.
  const hierarchyInput = {
    cityId: projectData.cityId || project.cityId,
    localityId: projectData.localityId || project.localityId,
  };
  const hierarchy = await validateProjectHierarchy(hierarchyInput);
  const locationStrings = buildLocationStrings(hierarchy.city, hierarchy.locality);
  projectData.city = locationStrings.city;
  projectData.cityId = hierarchy.city._id;
  projectData.localityId = hierarchy.locality._id;
  if (projectData.location !== undefined) {
    projectData.location = projectData.location.trim() || locationStrings.location;
  } else if (
    String(project.cityId) !== String(hierarchy.city._id) ||
    String(project.localityId) !== String(hierarchy.locality._id)
  ) {
    projectData.location = locationStrings.location;
  }

  // Update publishedAt timestamp if status changed to published
  if (projectData.status === 'published' && project.status !== 'published') {
    projectData.publishedAt = new Date();
  }

  const updatedBy = req.user?._id || null;
  const updatedProject = await Project.findByIdAndUpdate(
    id,
    { ...projectData, updatedBy },
    { new: true, runValidators: true }
  )
    .populate(PROJECT_POPULATE)
    .lean();

  let updatedDetails = null;
  if (projectDetails) {
    updatedDetails = await ProjectDetail.findOneAndUpdate(
      { projectId: id },
      { ...projectDetails, projectId: id },
      { upsert: true, new: true, runValidators: true }
    );
  } else {
    updatedDetails = await ProjectDetail.findOne({ projectId: id });
  }

  res.status(200).json({
    success: true,
    message: 'Project updated successfully',
    data: {
      ...serializeProject(updatedProject),
      details: updatedDetails ? updatedDetails.toObject() : null,
    },
  });
});

/**
 * Admin: Update project publication status
 */
export const adminUpdateStatus = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  const validation = updateStatusSchema.safeParse(req.body);
  if (!validation.success) {
    return next(new AppError('Invalid status. Allowed values: draft, published, archived', 400));
  }

  const { status } = validation.data;
  const updateData = { status, updatedBy: req.user?._id || null };
  if (status === 'published') {
    updateData.publishedAt = new Date();
  }

  const project = await Project.findByIdAndUpdate(id, updateData, { new: true });
  if (!project) {
    return next(new AppError('Project not found', 404));
  }

  res.status(200).json({
    success: true,
    message: `Project status updated to ${status}`,
    data: project,
  });
});

/**
 * Admin: Delete project and associated details safely
 */
export const adminDeleteProject = asyncHandler(async (req, res, next) => {
  const { id } = req.params;

  const project = await Project.findById(id);
  if (!project) {
    return next(new AppError('Project not found', 404));
  }

  // Safely delete associated ProjectDetail
  await ProjectDetail.deleteMany({ projectId: id });
  await Project.findByIdAndDelete(id);

  // Decrement counts in master models
  if (project.cityId) {
    await City.findByIdAndUpdate(project.cityId, { $inc: { projectCount: -1 } });
  }
  if (project.developer) {
    await Developer.findOneAndUpdate(
      { slug: project.developer.toLowerCase().replace(/[^a-z0-9]+/g, '-') },
      { $inc: { projectCount: -1 } }
    );
  }

  res.status(200).json({
    success: true,
    message: `Project "${project.title}" deleted successfully`,
  });
});

/**
 * Admin: Upload media file (image or PDF) to Cloudinary
 */
export const adminUploadMedia = asyncHandler(async (req, res, next) => {
  if (!req.file) {
    return next(new AppError('No file provided for upload', 400));
  }

  try {
    const isPdf = req.file.mimetype === 'application/pdf';
    const folder = isPdf ? 'zvisory/projects/documents' : 'zvisory/projects/images';

    const result = await uploadToCloudinary(req.file.path, folder);

    res.status(200).json({
      success: true,
      message: 'File uploaded successfully',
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

/**
 * Admin: Validate an external media URL
 */
export const adminValidateMediaUrl = asyncHandler(async (req, res, next) => {
  const { url } = req.body;

  if (!url || typeof url !== 'string') {
    return next(new AppError('URL is required', 400));
  }

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return next(new AppError('URL must use http or https protocol', 400));
    }

    res.status(200).json({
      success: true,
      message: 'URL is valid',
      data: { url: parsed.href },
    });
  } catch (err) {
    return next(new AppError('Invalid URL format', 400));
  }
});

/**
 * Admin: Reference data for form dropdowns & autocompletes
 */
export const adminGetReferenceData = asyncHandler(async (_req, res) => {
  const [projectCities, registeredCities, projectDevelopers, registeredDevelopers, categories, propertyTypes, hierarchy] = await Promise.all([
    Project.distinct('city'),
    City.find({}).select('_id name slug state country status isFeatured projectCount').sort({ name: 1 }).lean(),
    Project.distinct('developer'),
    Developer.find({}).select('_id name slug logo headquarters status isFeatured displayOrder projectCount').sort({ name: 1 }).lean(),
    Project.distinct('categories'),
    Project.distinct('propertyType'),
    getHierarchyTree({ includeInactive: false }),
  ]);

  const allCityNames = Array.from(
    new Set([
      ...registeredCities.map((c) => c.name),
      ...projectCities.filter(Boolean),
    ])
  ).sort();

  const allDeveloperNames = Array.from(
    new Set([
      ...registeredDevelopers.map((d) => d.name),
      ...projectDevelopers.filter(Boolean),
    ])
  ).sort();

  res.status(200).json({
    success: true,
    data: {
      cities: allCityNames,
      registeredCities,
      hierarchy,
      localities: hierarchy.flatMap((c) =>
        c.localities.map((l) => ({ ...l, cityId: String(c._id), cityName: c.name }))
      ),
      developers: allDeveloperNames,
      registeredDevelopers,
      categories: Array.from(new Set(categories.flat().filter(Boolean))).sort(),
      propertyTypes: propertyTypes.filter(Boolean).sort(),
      defaultPropertyTypes: ['Apartments', 'High Rise', 'Low Rise', 'Plots', 'Commercial', 'Villas', 'Penthouse'],
      defaultCategories: ['Luxury', 'Ultra Luxury', 'Affordable', 'Residential', 'Commercial', 'Mixed Use'],
      launchStatuses: ['Pre Launch', 'New Launch', 'Under Construction', 'Ready to Move-In (New)', 'Ready to Move-In (Resale)'],
    },
  });
});

/**
 * Admin: Idempotent seeding of the 81-row sample dataset into MongoDB.
 * Creates missing Cities, Localities and Developers from the dataset.
 */
export const adminSeedExcelProjects = asyncHandler(async (_req, res, next) => {
  try {
    const summary = await seedProjectsFromSample({ ensureHierarchy: true });
    res.status(200).json({
      success: true,
      message: `Seeded sample dataset: ${summary.created} created, ${summary.updated} updated, ${summary.failed} failed.`,
      insertedCount: summary.created,
      updatedCount: summary.updated,
      totalProcessed: summary.totalRows,
      failedCount: summary.failed,
      errors: summary.errors,
      counts: summary.counts,
    });
  } catch (err) {
    return next(new AppError(`Seeding failed: ${err.message}`, 500));
  }
});

/**
 * Admin: Get real-time dashboard statistics from MongoDB
 */
export const adminGetStats = asyncHandler(async (_req, res) => {
  const [
    statusCounts,
    featuredCount,
    totalCitiesInDb,
    publishedCitiesInDb,
    distinctCitiesInProjects,
    totalDevelopers,
    distinctDevelopersInProjects,
    totalLocalities,
    activeLocalities,
    recentProjects,
    projectsByCityRaw,
  ] = await Promise.all([
    Project.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Project.countDocuments({ featured: true }),
    City.countDocuments(),
    City.countDocuments({ status: 'published' }),
    Project.distinct('cityId').then((arr) => arr.filter(Boolean).length),
    Developer.countDocuments(),
    Project.distinct('developer').then((arr) => arr.filter(Boolean).length),
    Locality.countDocuments(),
    Locality.countDocuments({ isActive: true }),
    Project.find({})
      .sort({ updatedAt: -1 })
      .limit(5)
      .select('title slug status launchStatus updatedAt cardBanner city developer')
      .lean(),
    Project.aggregate([
      {
        $group: {
          _id: '$cityId',
          total: { $sum: 1 },
          published: { $sum: { $cond: [{ $eq: ['$status', 'published'] }, 1, 0] } },
        },
      },
      {
        $lookup: {
          from: 'cities',
          localField: '_id',
          foreignField: '_id',
          as: 'cityDoc',
        },
      },
      { $unwind: { path: '$cityDoc', preserveNullAndEmptyArrays: true } },
      { $sort: { total: -1 } },
    ]),
  ]);

  const projectsByCity = projectsByCityRaw.map((row) => ({
    _id: row.cityDoc?.name || 'Unknown',
    cityId: row._id ? String(row._id) : null,
    total: row.total,
    published: row.published,
  }));

  const statusMap = { published: 0, draft: 0, archived: 0 };
  let total = 0;
  statusCounts.forEach((item) => {
    if (item._id && statusMap[item._id] !== undefined) {
      statusMap[item._id] = item.count;
    }
    total += item.count;
  });

  res.status(200).json({
    success: true,
    data: {
      projects: {
        total,
        published: statusMap.published,
        draft: statusMap.draft,
        archived: statusMap.archived,
        featured: featuredCount,
      },
      cities: totalCitiesInDb,
      cityStats: {
        total: totalCitiesInDb,
        published: publishedCitiesInDb,
        distinctInProjects: distinctCitiesInProjects,
      },
      localities: totalLocalities,
      localityStats: {
        total: totalLocalities,
        active: activeLocalities,
      },
      projectsByCity,
      developers: totalDevelopers,
      developerStats: {
        total: totalDevelopers,
        distinctInProjects: distinctDevelopersInProjects,
      },
      recentProjects,
    },
  });
});

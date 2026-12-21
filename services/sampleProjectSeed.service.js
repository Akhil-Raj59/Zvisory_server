import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import City from '../models/city.model.js';
import Locality from '../models/locality.model.js';
import Developer from '../models/developer.model.js';
import Project from '../models/project.model.js';
import ProjectDetail from '../models/projectDetail.model.js';
import CityPageConfig from '../models/cityPageConfig.model.js';
import { slugify } from './locationHierarchy.service.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CITY_META = {
  hyderabad: { state: 'Telangana', image: 'https://images.unsplash.com/photo-1506976785307-8732e854ad03?auto=format&fit=crop&w=1600&q=80' },
  gurugram: { state: 'Haryana', image: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1600&q=80' },
  bengaluru: { state: 'Karnataka', image: 'https://images.unsplash.com/photo-1596176530529-78163a4f7af2?auto=format&fit=crop&w=1600&q=80' },
  chennai: { state: 'Tamil Nadu', image: 'https://images.unsplash.com/photo-1582510003544-4d00b7f74220?auto=format&fit=crop&w=1600&q=80' },
};

const CITY_ALIASES = {
  gurgaon: 'Gurugram',
  gurugram: 'Gurugram',
  bangalore: 'Bengaluru',
  bengaluru: 'Bengaluru',
  hyderabad: 'Hyderabad',
  chennai: 'Chennai',
  madras: 'Chennai',
};

const isInvalid = (val) => {
  if (val === null || val === undefined || val === false) return true;
  const c = String(val).trim().toUpperCase();
  return c === '' || c === 'NULL' || c === 'NONE' || c === 'NO DATA' || c === 'NA' || c === 'N/A' || c === 'URL';
};
const clean = (val, def = '') => (isInvalid(val) ? def : String(val).trim());
const splitSemi = (val) => (isInvalid(val) ? [] : String(val).split(';').map((s) => s.trim()).filter((s) => !isInvalid(s)));

const parsePrice = (priceStr) => {
  if (isInvalid(priceStr)) return null;
  const str = String(priceStr).toLowerCase().replace(/,/g, '');
  const cr = str.match(/(?:₹|rs\.?)?\s*([\d.]+)\s*(?:cr|crore)/i);
  if (cr) return Math.round(parseFloat(cr[1]) * 10000000);
  const lac = str.match(/(?:₹|rs\.?)?\s*([\d.]+)\s*(?:lac|lakh|lacs)/i);
  if (lac) return Math.round(parseFloat(lac[1]) * 100000);
  const num = str.match(/[\d.]+/);
  if (num) {
    const n = parseFloat(num[0]);
    return n > 0 && n < 1000 ? Math.round(n * 10000000) : Math.round(n);
  }
  return null;
};

export function resolveSampleProjectPath() {
  const candidates = [
    path.resolve(__dirname, '../../zvisory-web/src/data/excel_projects_raw.json'),
    path.join(process.cwd(), 'zvisory-web/src/data/excel_projects_raw.json'),
    path.join(process.cwd(), '../zvisory-web/src/data/excel_projects_raw.json'),
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

async function ensureCityByName(rawCity, ensureMissing) {
  const name = CITY_ALIASES[String(rawCity || '').trim().toLowerCase()] || clean(rawCity);
  if (!name) return null;
  let city = await City.findOne({ name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') });
  if (!city && ensureMissing) {
    const meta = CITY_META[name.toLowerCase()] || {};
    city = await City.create({
      name,
      slug: slugify(name),
      state: meta.state || '',
      country: 'India',
      image: meta.image || 'https://images.unsplash.com/photo-1570129477492-45c003edd2be?auto=format&fit=crop&w=1600&q=80',
      status: 'published',
      isFeatured: true,
      shortDescription: `Verified luxury projects in ${name}.`,
    });
  }
  return city;
}

async function ensureLocalityByName(city, rawLocality, ensureMissing) {
  const name = clean(rawLocality).replace(/\s+/g, ' ');
  if (!name || !city) return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let locality = await Locality.findOne({
    cityId: city._id,
    $or: [{ name: new RegExp(`^${escaped}$`, 'i') }, { slug: slugify(name) }],
  });
  if (!locality && ensureMissing) {
    locality = await Locality.create({
      name,
      slug: slugify(name),
      cityId: city._id,
      isActive: true,
      isFeatured: false,
      displayOrder: 0,
    });
  }
  return locality;
}

async function ensureDeveloperByName(rawName, ensureMissing) {
  const name = clean(rawName);
  if (!name) return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let developer = await Developer.findOne({ name: new RegExp(`^${escaped}$`, 'i') });
  if (!developer && ensureMissing) {
    developer = await Developer.create({
      name,
      slug: slugify(name),
      status: 'published',
      isFeatured: false,
      displayOrder: 0,
    });
  }
  return developer;
}

function buildProjectFields(raw, title, developer, city, locality, slug) {
  const specTitles = splitSemi(raw.detail_section_title);
  const specValues = splitSemi(raw.detail_section_value);
  const detailSpecs = [];
  let landArea = clean(raw.land_area);
  let totalUnits = clean(raw.total_units);
  let elevation = '';
  let launchStatus = 'Under Construction';
  let possessionText = '';
  specTitles.forEach((t, i) => {
    const v = specValues[i] || '';
    if (!t || !v) return;
    detailSpecs.push({ label: t, value: v });
    const lt = t.toLowerCase();
    if (!landArea && (lt.includes('land') || lt.includes('area'))) landArea = v;
    if (!totalUnits && lt.includes('units')) totalUnits = v;
    if (!elevation && lt.includes('elevation')) elevation = v;
    if (lt.includes('status')) launchStatus = v;
    if (!possessionText && lt.includes('possession')) possessionText = v;
  });

  const startingPrice = clean(raw.startingPrice || raw.unnamed_col_10, 'Price On Request');
  const priceNumeric = parsePrice(startingPrice);
  const unitTypeStr = clean(raw.unitType || raw.banner_info_section_value || raw.unnamed_col_9);
  const unitConfigurations = unitTypeStr ? unitTypeStr.split(',').map((s) => s.trim()).filter(Boolean) : ['3 BHK', '4 BHK'];
  const categories = splitSemi(raw.categories);
  if (categories.length === 0) categories.push('Luxury');
  const bannerUrl = clean(raw.banner_url, 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1200&q=80');
  const overviewDesc = clean(raw.overview_section_description, `${title} offers world-class living spaces designed for comfort, luxury, and serenity.`);
  const overviewImages = splitSemi(raw.overview_images_section_url);
  if (overviewImages.length === 0) overviewImages.push(bannerUrl);
  const galleryImages = splitSemi(raw.gallery_section_images_url);
  if (galleryImages.length === 0) galleryImages.push(bannerUrl);

  const keywords = Array.from(new Set([
    slug,
    city.name,
    locality.name,
    developer.name,
    ...splitSemi(raw.keywords),
    ...splitSemi(raw.keywords_1),
  ]));

  const projectFields = {
    title,
    slug,
    keywords,
    secondaryKeywords: splitSemi(raw.keywords_1),
    developer: developer.name,
    city: city.name,
    cityId: city._id,
    localityId: locality._id,
    location: `${locality.name}, ${city.name}`,
    categories,
    propertyType: clean(raw.propertyType, 'Apartments'),
    startingPrice,
    priceNumeric,
    priceMaxNumeric: null,
    unitConfigurations,
    unitSizes: clean(raw.unit_sizes || raw.unnamed_col_11, 'Custom Layouts'),
    landArea,
    totalUnits,
    elevation,
    launchStatus,
    possessionText,
    paymentPlan: clean(raw.paymentPlan, 'Construction Linked Plan'),
    reraNumber: clean(raw.rera_number, ''),
    cardBanner: bannerUrl,
    bannerUrl,
    shortDescription: overviewDesc.slice(0, 190),
    status: 'published',
    featured: false,
    seo: {
      title: clean(raw.metadata_og_title, `${title} | Zvisory`),
      description: clean(raw.metadata_og_description, overviewDesc.slice(0, 160)),
      ogTitle: clean(raw.metadata_og_title, `${title} | Zvisory`),
      ogDescription: clean(raw.metadata_og_description, overviewDesc.slice(0, 160)),
      ogImage: clean(raw.metadata_og_image, bannerUrl),
    },
    gtag: { gtagId: clean(raw.gtag_id), gtagSendTo: clean(raw.gtag_send_to) },
    publishedAt: new Date(),
  };

  const amenityImg = clean(raw.amenities_detail_section_image);
  const amenityItems = splitSemi(raw.amenities_detail_section_title).map((n) => ({ name: n, image: amenityImg, description: '' }));
  const planNames = splitSemi(raw.plan_section_details_plan_name);
  const planValues = splitSemi(raw.plan_section_details_plan_value);
  const planPrices = splitSemi(raw.plan_section_details_plan_base_price);
  const plans = planNames.map((n, i) => ({ name: n, value: planValues[i] || 'Spacious Layout', basePrice: planPrices[i] || '', image: '' }));

  const advCategories = [];
  const advRaw = clean(raw.advantage_section_lists);
  if (advRaw) {
    advRaw.split('|').forEach((block) => {
      const parts = block.split(';').map((s) => s.trim()).filter((s) => !isInvalid(s));
      if (parts.length > 0) advCategories.push({ category: parts[0], items: parts.slice(1) });
    });
  }

  const infoSections = [];
  [
    { img: raw.info_section1_image, h: raw.info_section1_heading, t: raw.info_section1_title, v: raw.info_section1_description_varaint, d: raw.info_section1_description },
    { img: raw.info_section2_image, h: raw.info_section2_heading, t: raw.info_section2_title, v: raw.info_section2_description_varaint, d: raw.info_section2_description },
    { img: raw.info_section3_image, h: raw.info_section3_heading, t: raw.info_section3_title, v: raw.info_section3_description_varaint, d: raw.info_section3_description },
  ].forEach((sec, i) => {
    if (!isInvalid(sec.d) || !isInvalid(sec.t)) {
      infoSections.push({
        heading: clean(sec.h, `Highlight ${i + 1}`),
        title: clean(sec.t),
        description: clean(sec.d),
        image: clean(sec.img),
        variant: clean(sec.v, 'para'),
      });
    }
  });

  const offers = [];
  if (!isInvalid(raw.offer_section_1)) offers.push(String(raw.offer_section_1).trim());
  if (!isInvalid(raw.offer_section_2)) offers.push(String(raw.offer_section_2).trim());

  const documents = [];
  const docsRaw = clean(raw.documents);
  if (docsRaw) {
    docsRaw.split('|').forEach((b) => {
      const parts = b.split(';').map((s) => s.trim());
      if (parts.length >= 1 && parts[0]) documents.push({ url: parts[0], name: parts[1] || 'Project Brochure', type: parts[2] || 'PDF' });
    });
  }

  const faqQuestions = splitSemi(raw.faq_section_questions);
  const faqAnswers = splitSemi(raw.faq_section_answers);
  const faqs = [];
  faqQuestions.forEach((q, i) => {
    if (q && faqAnswers[i]) faqs.push({ question: q, answer: faqAnswers[i] });
  });

  const detailFields = {
    detailSpecs,
    detailSpecsImage: clean(raw.detail_section_image),
    bannerStatLabels: splitSemi(raw.banner_info_section_name).length > 0
      ? splitSemi(raw.banner_info_section_name)
      : ['Unit Typology', 'Starting Price', 'Unit Size', 'Location'],
    overview: {
      heading: clean(raw.overview_section_heading, 'Project Overview'),
      title: clean(raw.overview_section_title, title),
      description: overviewDesc,
      images: overviewImages,
      highlights: [{ label: `${locality.name}, ${city.name}` }],
    },
    amenities: {
      heading: clean(raw.amenities_section_heading, 'Amenities'),
      title: clean(raw.amenities_section_title, 'Designed to meet the highest criteria'),
      items: amenityItems,
    },
    floorPlans: {
      heading: clean(raw.plan_section_heading, 'Floor Plans'),
      title: clean(raw.plan_section_title, 'Sophisticated and Spacious'),
      plans,
    },
    gallery: {
      heading: clean(raw.gallery_section_heading, 'Gallery'),
      title: clean(raw.gallery_section_title, 'Photos & Media'),
      description: clean(raw.gallery_section_description),
      images: galleryImages,
    },
    locationAdvantages: {
      heading: clean(raw.advantage_section_heading, 'Location Advantage'),
      title: clean(raw.advantage_section_title, 'Prime Connectivity'),
      categories: advCategories,
    },
    infoSections,
    offers,
    documents,
    faqs,
    contact: {
      heading: clean(raw.contact_section_heading, 'Contact Us'),
      title: clean(raw.contact_section_title, 'Schedule a Visit'),
      locationMapUrl: clean(raw.contact_section_location),
      phone: '+91 99999 99999',
      email: 'contactus@zvisory.com',
    },
  };

  return { projectFields, detailFields };
}

/**
 * Seed projects from the canonical 81-row sample dataset.
 * Idempotent: projects are upserted by slug and details by projectId.
 */
export async function seedProjectsFromSample({ ensureHierarchy = true, filePath = null } = {}) {
  const sourcePath = filePath || resolveSampleProjectPath();
  if (!sourcePath) throw new Error('excel_projects_raw.json could not be loaded');
  const rawData = JSON.parse(fs.readFileSync(sourcePath, 'utf-8'));
  if (!Array.isArray(rawData)) throw new Error('Sample dataset must be an array');

  let created = 0;
  let updated = 0;
  const errors = [];
  const touchedCities = new Map();
  const touchedDevelopers = new Map();

  for (let idx = 0; idx < rawData.length; idx++) {
    const raw = rawData[idx];
    const title = clean(raw.project_title, `Project ${idx + 1}`);
    try {
      let slug = clean(raw.keywords) ? slugify(clean(raw.keywords).split(';')[0]) : slugify(title);
      if (!slug) slug = `project-${idx + 1}`;

      const cityNameRaw = String(raw.locations || '').split(';')[0].trim();
      const city = await ensureCityByName(cityNameRaw, ensureHierarchy);
      if (!city) throw new Error(`Unknown city "${cityNameRaw || '(missing)'}"`);
      const locality = await ensureLocalityByName(city, raw.locality, ensureHierarchy);
      if (!locality) throw new Error(`Missing locality for row ${idx + 1} (city "${city.name}")`);
      const developer = await ensureDeveloperByName(raw.developer, ensureHierarchy);
      if (!developer) throw new Error(`Missing developer for row ${idx + 1}`);

      const { projectFields, detailFields } = buildProjectFields(raw, title, developer, city, locality, slug);
      const existing = await Project.findOne({ slug }).select('_id').lean();
      const project = await Project.findOneAndUpdate(
        { slug },
        { $set: projectFields },
        { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
      );
      await ProjectDetail.findOneAndUpdate(
        { projectId: project._id },
        { $set: { ...detailFields, projectId: project._id } },
        { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
      );
      if (existing) updated += 1; else created += 1;
      touchedCities.set(String(city._id), city);
      touchedDevelopers.set(String(developer._id), developer);
    } catch (err) {
      errors.push({ row: idx + 1, title, error: err.message });
    }
  }

  // Feature top localities and developers from the real dataset.
  const allCities = await City.find({}).lean();
  for (const city of allCities) {
    const localities = await Locality.find({ cityId: city._id }).lean();
    const counts = await Project.aggregate([
      { $match: { cityId: city._id, status: 'published' } },
      { $group: { _id: '$localityId', count: { $sum: 1 } } },
    ]);
    const countMap = new Map(counts.map((r) => [String(r._id), r.count]));
    const ranked = localities
      .map((l) => ({ ...l, projectCount: countMap.get(String(l._id)) || 0 }))
      .sort((a, b) => b.projectCount - a.projectCount || a.name.localeCompare(b.name));
    for (let i = 0; i < ranked.length; i++) {
      await Locality.findByIdAndUpdate(ranked[i]._id, {
        $set: { isFeatured: i < 3, displayOrder: i },
      });
    }
    // Feature the top project in each city by adding featured flag to first row.
    const topProject = await Project.findOne({ cityId: city._id, status: 'published' })
      .sort({ priceNumeric: -1 })
      .select('_id')
      .lean();
    if (topProject) {
      await Project.updateMany({ cityId: city._id }, { $set: { featured: false } });
      await Project.findByIdAndUpdate(topProject._id, { $set: { featured: true } });
      const more = await Project.find({ cityId: city._id, status: 'published', _id: { $ne: topProject._id } })
        .sort({ createdAt: -1 })
        .limit(3)
        .select('_id');
      if (more.length > 0) {
        await Project.updateMany({ _id: { $in: more.map((p) => p._id) } }, { $set: { featured: true } });
      }
    }
    const publishedCount = await Project.countDocuments({ cityId: city._id, status: 'published' });
    await City.findByIdAndUpdate(city._id, { $set: { projectCount: publishedCount } });
  }

  const developers = await Developer.find({}).lean();
  const devCounts = await Project.aggregate([
    { $group: { _id: { $toLower: '$developer' }, count: { $sum: 1 } } },
  ]);
  const devCountMap = new Map(devCounts.map((r) => [r._id, r.count]));
  const rankedDevs = developers
    .map((d) => ({ ...d, projectCount: devCountMap.get((d.name || '').toLowerCase()) || 0 }))
    .sort((a, b) => b.projectCount - a.projectCount || a.name.localeCompare(b.name));
  for (let i = 0; i < rankedDevs.length; i++) {
    await Developer.findByIdAndUpdate(rankedDevs[i]._id, {
      $set: {
        projectCount: rankedDevs[i].projectCount,
        isFeatured: i < 6 && rankedDevs[i].projectCount > 0,
        displayOrder: i,
      },
    });
  }

  // Hyderabad city page config from actual locality records and counts.
  const hyderabad = await City.findOne({ slug: 'hyderabad' }).lean();
  if (hyderabad) {
    const locs = await Locality.find({ cityId: hyderabad._id }).sort({ displayOrder: 1, name: 1 }).lean();
    const devs = await Developer.find({ status: 'published' }).sort({ displayOrder: 1, name: 1 }).limit(8).lean();
    await CityPageConfig.findOneAndUpdate(
      { city: hyderabad._id },
      {
        $set: {
          city: hyderabad._id,
          locations: locs.map((loc, index) => ({ locality: loc._id, enabled: true, order: index })),
          statuses: [
            { key: 'pre-launch', enabled: true, order: 0 },
            { key: 'new-launch', enabled: true, order: 1 },
            { key: 'under-construction', enabled: true, order: 2 },
            { key: 'ready-to-move-in-new', enabled: true, order: 3 },
          ],
          propertyTypes: [
            { key: 'high-rise', enabled: true, order: 0 },
            { key: 'low-rise', enabled: true, order: 1 },
            { key: 'plots', enabled: true, order: 2 },
            { key: 'commercial', enabled: true, order: 3 },
          ],
          priceRanges: [
            { label: 'Under 2 Cr', min: 0, max: 20000000, enabled: true, order: 0 },
            { label: '2 – 4 Cr', min: 20000000, max: 40000000, enabled: true, order: 1 },
            { label: '4 – 6 Cr', min: 40000000, max: 60000000, enabled: true, order: 2 },
            { label: '6 Cr +', min: 60000000, max: null, enabled: true, order: 3 },
          ],
          featuredDevelopers: devs.map((d, index) => ({ developer: d._id, enabled: true, order: index })),
          topSearches: locs.slice(0, 4).map((loc, index) => ({
            label: `Projects in ${loc.name}, Hyderabad`,
            filters: { city: 'Hyderabad', locality: loc.slug },
            enabled: true,
            order: index,
          })),
        },
      },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
    );
  }

  return {
    totalRows: rawData.length,
    created,
    updated,
    failed: errors.length,
    errors,
    counts: {
      cities: await City.countDocuments(),
      localities: await Locality.countDocuments(),
      developers: await Developer.countDocuments(),
      projects: await Project.countDocuments(),
      projectDetails: await ProjectDetail.countDocuments(),
    },
  };
}

import mongoose from 'mongoose';
import City from '../models/city.model.js';
import Locality from '../models/locality.model.js';
import Developer from '../models/developer.model.js';
import Project from '../models/project.model.js';
import ProjectDetail from '../models/projectDetail.model.js';

export const slugify = (text = '') =>
  String(text)
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w-]+/g, '')
    .replace(/--+/g, '-')
    .replace(/^-+/, '')
    .replace(/-+$/, '');

export function assertTargetDatabase() {
  const uri = process.env.MONGO_URI || '';
  const name = mongoose.connection?.name;
  const host = mongoose.connection?.host || '';
  const uriLooksRight = uri.includes('cluster0.jkoiwmf.mongodb.net') && uri.includes('/zvisory');
  const connectedLooksRight = name === 'zvisory' && /mongodb\.net$/i.test(host);
  if (!uriLooksRight || !connectedLooksRight) {
    throw new Error(
      `Refusing to continue: expected the zvisory test database, got db="${name}" host="${host}".`
    );
  }
}

export async function ensureCity(data) {
  const slug = data.slug || slugify(data.name);
  return City.findOneAndUpdate(
    { slug },
    {
      $set: {
        name: data.name,
        slug,
        state: data.state || '',
        country: data.country || 'India',
        image: data.image,
        startingPrice: data.startingPrice || '₹1.5 Cr*',
        shortDescription: data.shortDescription || '',
        description: data.description || '',
        highlights: data.highlights || [],
        gallery: data.gallery || [],
        status: data.status || 'published',
        isFeatured: Boolean(data.isFeatured),
      },
    },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
  );
}

export async function ensureLocality(cityDoc, data) {
  const slug = data.slug || slugify(data.name);
  return Locality.findOneAndUpdate(
    { cityId: cityDoc._id, slug },
    {
      $set: {
        name: data.name,
        slug,
        cityId: cityDoc._id,
        isFeatured: Boolean(data.isFeatured),
        displayOrder: Number(data.displayOrder) || 0,
        isActive: data.isActive !== false,
        image: data.image || '',
        shortDescription: data.shortDescription || '',
      },
    },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
  );
}

export async function ensureDeveloper(data) {
  const slug = data.slug || slugify(data.name);
  return Developer.findOneAndUpdate(
    { slug },
    {
      $set: {
        name: data.name,
        slug,
        logo: data.logo || '',
        shortDescription: data.shortDescription || '',
        description: data.description || '',
        website: data.website || '',
        headquarters: data.headquarters || '',
        status: data.status || 'published',
        isFeatured: Boolean(data.isFeatured),
        displayOrder: Number(data.displayOrder) || 0,
      },
    },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
  );
}

export async function upsertProject({ city, locality, data }) {
  const slug = data.slug || slugify(data.title);
  const location = `${locality.name}, ${city.name}`;
  const keywords = Array.from(
    new Set([slug, city.name, locality.name, ...(data.keywords || [])])
  );

  const project = await Project.findOneAndUpdate(
    { slug },
    {
      $set: {
        title: data.title,
        slug,
        keywords,
        secondaryKeywords: data.secondaryKeywords || [],
        developer: data.developer,
        city: city.name,
        cityId: city._id,
        localityId: locality._id,
        location,
        categories: data.categories || ['Luxury'],
        propertyType: data.propertyType || 'Apartments',
        startingPrice: data.startingPrice || 'Price On Request',
        priceNumeric: data.priceNumeric ?? null,
        priceMaxNumeric: data.priceMaxNumeric ?? null,
        unitConfigurations: data.unitConfigurations || [],
        unitSizes: data.unitSizes || '',
        landArea: data.landArea || '',
        totalUnits: data.totalUnits || '',
        elevation: data.elevation || '',
        launchStatus: data.launchStatus || 'Under Construction',
        possessionText: data.possessionText || '',
        possessionDate: data.possessionDate ? new Date(data.possessionDate) : null,
        paymentPlan: data.paymentPlan || 'Construction Linked Plan',
        reraNumber: data.reraNumber || '',
        reraUrl: data.reraUrl || '',
        cardBanner: data.image || '',
        bannerUrl: data.image || '',
        shortDescription: data.description || '',
        status: data.status || 'published',
        featured: Boolean(data.featured),
        isOnHomeCarousel: Boolean(data.featured),
        isFlagshipProject: Boolean(data.featured),
        seo: {
          title: `${data.title} | Zvisory`,
          description: data.description || '',
          ogTitle: `${data.title} | Zvisory`,
          ogDescription: data.description || '',
          ogImage: data.image || '',
        },
        publishedAt: new Date(),
      },
    },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
  );

  const banner = data.image || '';
  await ProjectDetail.findOneAndUpdate(
    { projectId: project._id },
    {
      $set: {
        projectId: project._id,
        detailSpecs: [
          { label: 'Developer', value: data.developer },
          { label: 'Land Area', value: data.landArea || '—' },
          { label: 'Total Units', value: data.totalUnits || '—' },
          { label: 'Elevation', value: data.elevation || '—' },
          { label: 'Launch Status', value: data.launchStatus || 'Under Construction' },
          { label: 'Possession', value: data.possessionText || 'On Request' },
        ],
        detailSpecsImage: banner,
        bannerStatLabels: ['Unit Typology', 'Starting Price', 'Unit Size', 'Location'],
        overview: {
          heading: 'Project Overview',
          title: data.title,
          description: data.description || '',
          images: banner ? [banner] : [],
          highlights: [
            { label: `${locality.name}, ${city.name}` },
            { label: data.possessionText ? `Possession ${data.possessionText}` : 'RERA registered' },
          ],
        },
        amenities: {
          heading: 'Amenities',
          title: 'Designed to meet the highest criteria',
          items: [
            { name: 'Swimming Pool' },
            { name: 'Fitness Centre' },
            { name: 'Clubhouse' },
            { name: 'Landscaped Gardens' },
            { name: 'Kids Play Area' },
            { name: '24x7 Security' },
          ],
        },
        floorPlans: {
          heading: 'Floor Plans',
          title: 'Sophisticated and Spacious',
          plans: (data.unitConfigurations || []).map((name) => ({
            name,
            value: data.unitSizes || '',
            basePrice: data.startingPrice || '',
          })),
        },
        gallery: {
          heading: 'Gallery',
          title: 'Photos & Media',
          description: '',
          images: banner ? [banner] : [],
        },
        locationAdvantages: {
          heading: 'Location Advantage',
          title: 'Prime Connectivity',
          categories: [
            { category: 'Connectivity', items: [locality.name, city.name] },
            { category: 'Healthcare', items: ['Multi-speciality hospitals nearby'] },
            { category: 'Education', items: ['Reputed schools and colleges nearby'] },
          ],
        },
        infoSections: [
          {
            heading: 'Location',
            title: `Located in ${locality.name}, ${city.name}`,
            description: `${data.title} is located in ${locality.name}, ${city.name}.`,
            image: banner,
            variant: 'para',
          },
        ],
        offers: [],
        documents: [],
        faqs: [
          {
            question: `Where is ${data.title} located?`,
            answer: `${data.title} is located in ${locality.name}, ${city.name}.`,
          },
          {
            question: `What configurations are available at ${data.title}?`,
            answer:
              (data.unitConfigurations || []).length > 0
                ? `Available configurations include ${(data.unitConfigurations || []).join(', ')}.`
                : 'Please contact the advisory team for available configurations.',
          },
        ],
        contact: {
          heading: 'Contact Us',
          title: 'Schedule a Visit',
          locationMapUrl: '',
          phone: '+91 99999 99999',
          email: 'contactus@zvisory.com',
        },
      },
    },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
  );
  return project;
}

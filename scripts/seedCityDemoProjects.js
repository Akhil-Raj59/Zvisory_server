/**
 * City Page demo seed — exactly 9 projects for Hyderabad.
 *
 * Safe to re-run:
 *   - every project is matched by its stable `demo-...` slug (upsert, no duplicates)
 *   - existing projects, cities and developers are never deleted
 *   - developer records are created only when missing
 *   - the demo records are marked with the "zvisory-demo" keyword
 *
 * Usage: node scripts/seedCityDemoProjects.js
 */
import 'dotenv/config';
import connectDB from '../config/dbConnection.js';
import Project from '../models/project.model.js';
import ProjectDetail from '../models/projectDetail.model.js';
import City from '../models/city.model.js';
import Developer from '../models/developer.model.js';

const CITY = 'Hyderabad';
const DEMO_KEYWORD = 'zvisory-demo';

const img = (id) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1600&q=80`;

const DEVELOPERS = [
  { name: 'Godrej Properties', slug: 'godrej-properties', headquarters: 'Mumbai, Maharashtra' },
  { name: 'Brigade Group', slug: 'brigade-group', headquarters: 'Bengaluru, Karnataka' },
  { name: 'Sattva Group', slug: 'sattva-group', headquarters: 'Bengaluru, Karnataka' },
  { name: 'Sumadhura Group', slug: 'sumadhura-group', headquarters: 'Hyderabad, Telangana' },
];

const DEMO_PROJECTS = [
  {
    title: 'Zvisory Demo — Godrej Emerald Heights',
    slug: 'demo-godrej-emerald-heights-kokapet',
    developer: 'Godrej Properties',
    microMarket: 'Kokapet',
    propertyType: 'High Rise',
    launchStatus: 'Pre Launch',
    priceNumeric: 24000000,
    priceMaxNumeric: 41000000,
    startingPrice: '₹ 2.40 Cr onwards',
    unitConfigurations: ['3 BHK', '4 BHK'],
    unitSizes: '1850 - 3200 sq.ft.',
    possessionDate: '2029-06-30',
    possessionText: 'Jun 2029',
    elevation: 'G + 42',
    totalUnits: '420 Units',
    landArea: '6.4 Acres',
    reraNumber: 'P02400009876',
    featured: true,
    image: img('photo-1545324418-cc1a3fa10c00'),
    description:
      'A pre-launch high-rise community beside the Kokapet financial corridor, with sky decks, a clubhouse and direct access to the Outer Ring Road.',
  },
  {
    title: 'Zvisory Demo — Brigade Gateway Residences',
    slug: 'demo-brigade-gateway-residences-gachibowli',
    developer: 'Brigade Group',
    microMarket: 'Gachibowli',
    propertyType: 'High Rise',
    launchStatus: 'New Launch',
    priceNumeric: 31000000,
    priceMaxNumeric: 52000000,
    startingPrice: '₹ 3.10 Cr onwards',
    unitConfigurations: ['3 BHK', '4 BHK'],
    unitSizes: '2100 - 3600 sq.ft.',
    possessionDate: '2028-12-31',
    possessionText: 'Dec 2028',
    elevation: 'G + 38',
    totalUnits: '360 Units',
    landArea: '5.2 Acres',
    reraNumber: 'P02400008765',
    featured: true,
    image: img('photo-1486406146926-c627a92ad1ab'),
    description:
      'A newly launched gated tower cluster in Gachibowli, minutes from the IT corridor, with a 40,000 sq.ft. clubhouse and landscaped podiums.',
  },
  {
    title: 'Zvisory Demo — Sattva Low Rise Enclave',
    slug: 'demo-sattva-low-rise-enclave-kondapur',
    developer: 'Sattva Group',
    microMarket: 'Kondapur',
    propertyType: 'Low Rise',
    launchStatus: 'Under Construction',
    priceNumeric: 16500000,
    priceMaxNumeric: 24500000,
    startingPrice: '₹ 1.65 Cr onwards',
    unitConfigurations: ['2 BHK', '3 BHK'],
    unitSizes: '1250 - 1980 sq.ft.',
    possessionDate: '2027-09-30',
    possessionText: 'Sep 2027',
    elevation: 'G + 4',
    totalUnits: '128 Units',
    landArea: '3.1 Acres',
    reraNumber: 'P02400007654',
    featured: true,
    image: img('photo-1512917774080-9991f1c4c750'),
    description:
      'Low-rise independent floors in Kondapur with private decks, a central green court and a short walk to schools, retail and the metro corridor.',
  },
  {
    title: 'Zvisory Demo — Sumadhura Skyline Financial District',
    slug: 'demo-sumadhura-skyline-financial-district',
    developer: 'Sumadhura Group',
    microMarket: 'Financial District',
    propertyType: 'High Rise',
    launchStatus: 'Under Construction',
    priceNumeric: 42000000,
    priceMaxNumeric: 68000000,
    startingPrice: '₹ 4.20 Cr onwards',
    unitConfigurations: ['3 BHK', '4 BHK', '5 BHK'],
    unitSizes: '2450 - 4300 sq.ft.',
    possessionDate: '2028-03-31',
    possessionText: 'Mar 2028',
    elevation: 'G + 45',
    totalUnits: '310 Units',
    landArea: '4.8 Acres',
    reraNumber: 'P02400006543',
    featured: true,
    image: img('photo-1470723710355-95304d8aece4'),
    description:
      'Ultra-luxury sky residences in the Financial District with a 60th-floor sky lounge, concierge services and uninterrupted city views.',
  },
  {
    title: 'Zvisory Demo — Godrej Narsingi Grand',
    slug: 'demo-godrej-narsingi-grand',
    developer: 'Godrej Properties',
    microMarket: 'Narsingi',
    propertyType: 'High Rise',
    launchStatus: 'Ready to move in (New)',
    priceNumeric: 56000000,
    priceMaxNumeric: 82000000,
    startingPrice: '₹ 5.60 Cr onwards',
    unitConfigurations: ['4 BHK', '5 BHK'],
    unitSizes: '3200 - 5100 sq.ft.',
    possessionDate: '2026-11-30',
    possessionText: 'Nov 2026',
    elevation: 'G + 34',
    totalUnits: '220 Units',
    landArea: '4.1 Acres',
    reraNumber: 'P02400005432',
    featured: true,
    image: img('photo-1460317442991-0ec209397118'),
    description:
      'Completed luxury residences in Narsingi overlooking the Gandipet lake, with ready-to-move 4 and 5 BHK homes and a private club.',
  },
  {
    title: 'Zvisory Demo — Brigade Tellapur Plots',
    slug: 'demo-brigade-tellapur-plots',
    developer: 'Brigade Group',
    microMarket: 'Tellapur',
    propertyType: 'Plots',
    launchStatus: 'Pre Launch',
    priceNumeric: 8500000,
    priceMaxNumeric: 15000000,
    startingPrice: '₹ 0.85 Cr onwards',
    unitConfigurations: ['Plots'],
    unitSizes: '1800 - 4000 sq.ft.',
    possessionDate: '2027-03-31',
    possessionText: 'Mar 2027',
    elevation: 'Gated Layout',
    totalUnits: '184 Plots',
    landArea: '22 Acres',
    reraNumber: 'P02400004321',
    featured: false,
    image: img('photo-1500382017468-9049fed747ef'),
    description:
      'A pre-launch plotted development in Tellapur with tree-lined avenues, underground utilities and a residents club on a 22-acre gated layout.',
  },
  {
    title: 'Zvisory Demo — Sattva Gachibowli Business Suites',
    slug: 'demo-sattva-gachibowli-business-suites',
    developer: 'Sattva Group',
    microMarket: 'Gachibowli',
    propertyType: 'Commercial',
    launchStatus: 'New Launch',
    priceNumeric: 12000000,
    priceMaxNumeric: 36000000,
    startingPrice: '₹ 1.20 Cr onwards',
    unitConfigurations: ['Office Suites', 'Retail'],
    unitSizes: '900 - 5200 sq.ft.',
    possessionDate: '2028-06-30',
    possessionText: 'Jun 2028',
    elevation: 'G + 18',
    totalUnits: '96 Units',
    landArea: '2.6 Acres',
    reraNumber: 'P02400003210',
    featured: true,
    image: img('photo-1497366754035-f200968a6e72'),
    description:
      'Grade A office suites and high-street retail in Gachibowli, designed for occupiers who want a walkable work district beside the IT hub.',
  },
  {
    title: 'Zvisory Demo — Sumadhura Shamshabad Garden Floors',
    slug: 'demo-sumadhura-shamshabad-garden-floors',
    developer: 'Sumadhura Group',
    microMarket: 'Shamshabad',
    propertyType: 'Low Rise',
    launchStatus: 'Under Construction',
    priceNumeric: 29000000,
    priceMaxNumeric: 38000000,
    startingPrice: '₹ 2.90 Cr onwards',
    unitConfigurations: ['3 BHK', '4 BHK'],
    unitSizes: '1650 - 2400 sq.ft.',
    possessionDate: '2027-12-31',
    possessionText: 'Dec 2027',
    elevation: 'G + 3',
    totalUnits: '144 Units',
    landArea: '3.8 Acres',
    reraNumber: 'P02400002109',
    featured: false,
    image: img('photo-1568605114967-8130f3a36994'),
    description:
      'Low-rise garden floors near the airport corridor at Shamshabad, with private terraces, a clubhouse and quick access to the ORR.',
  },
  {
    title: 'Zvisory Demo — Godrej Banjara Hills Heritage',
    slug: 'demo-godrej-banjara-hills-heritage',
    developer: 'Godrej Properties',
    microMarket: 'Banjara Hills',
    propertyType: 'Low Rise',
    launchStatus: 'Ready to move in (Re Sale)',
    priceNumeric: 75000000,
    priceMaxNumeric: 110000000,
    startingPrice: '₹ 7.50 Cr onwards',
    unitConfigurations: ['4 BHK', '5 BHK'],
    unitSizes: '3800 - 5600 sq.ft.',
    possessionDate: '2025-12-31',
    possessionText: 'Ready to move',
    elevation: 'G + 8',
    totalUnits: '64 Units',
    landArea: '2.2 Acres',
    reraNumber: 'P02400001098',
    featured: false,
    image: img('photo-1600585154340-be6161a56a0c'),
    description:
      'A resale collection of limited-edition residences in Banjara Hills, close to Jubilee Hills, premium retail and the city business district.',
  },
];

const CITY_DESCRIPTION =
  'Hyderabad is one of India’s fastest-growing luxury property markets, led by the Financial District, Kokapet, Gachibowli and Narsingi. Verified high-rise residences, low-rise floors, gated plots and Grade A commercial suites sit along the Outer Ring Road and the IT corridor, with strong rental demand from the technology workforce.';

async function seed() {
  console.log('Connecting to MongoDB...');
  await connectDB();

  const city = await City.findOne({ slug: 'hyderabad' });
  if (!city) {
    throw new Error(
      'City "hyderabad" was not found. Create the city first; this seed never creates or deletes cities.'
    );
  }

  await City.updateOne(
    { _id: city._id },
    {
      $set: {
        name: CITY,
        shortDescription:
          'Verified luxury homes, plots and commercial spaces across Hyderabad’s prime corridors.',
        description: CITY_DESCRIPTION,
      },
    }
  );

  for (const dev of DEVELOPERS) {
    await Developer.findOneAndUpdate(
      { slug: dev.slug },
      {
        $setOnInsert: {
          name: dev.name,
          slug: dev.slug,
          logo: '',
          headquarters: dev.headquarters,
          status: 'published',
        },
      },
      { upsert: true, new: true }
    );
  }

  let created = 0;
  let updated = 0;

  for (const demo of DEMO_PROJECTS) {
    const existing = await Project.findOne({ slug: demo.slug }).select('_id').lean();

    const payload = {
      title: demo.title,
      slug: demo.slug,
      keywords: [DEMO_KEYWORD, demo.microMarket, CITY],
      secondaryKeywords: [DEMO_KEYWORD],
      developer: demo.developer,
      city: CITY,
      microMarket: demo.microMarket,
      location: `${demo.microMarket}, ${CITY}`,
      categories: ['Luxury', DEMO_KEYWORD],
      propertyType: demo.propertyType,
      startingPrice: demo.startingPrice,
      priceNumeric: demo.priceNumeric,
      priceMaxNumeric: demo.priceMaxNumeric,
      unitConfigurations: demo.unitConfigurations,
      unitSizes: demo.unitSizes,
      landArea: demo.landArea,
      totalUnits: demo.totalUnits,
      elevation: demo.elevation,
      launchStatus: demo.launchStatus,
      possessionDate: new Date(demo.possessionDate),
      possessionText: demo.possessionText,
      paymentPlan: 'Construction Linked Plan',
      reraNumber: demo.reraNumber,
      reraUrl: '',
      cardBanner: demo.image,
      bannerUrl: demo.image,
      shortDescription: demo.description,
      status: 'published',
      featured: demo.featured,
      isOnHomeCarousel: false,
      isFlagshipProject: demo.featured,
      publishedAt: new Date(),
      seo: {
        title: `${demo.title} | Zvisory`,
        description: demo.description,
        ogTitle: `${demo.title} | Zvisory`,
        ogDescription: demo.description,
        ogImage: demo.image,
      },
    };

    const project = await Project.findOneAndUpdate(
      { slug: demo.slug },
      { $set: payload },
      { upsert: true, new: true, runValidators: true }
    );

    await ProjectDetail.findOneAndUpdate(
      { projectId: project._id },
      {
        $set: {
          projectId: project._id,
          detailSpecs: [
            { label: 'Developer', value: demo.developer },
            { label: 'Configuration', value: demo.unitConfigurations.join(', ') },
            { label: 'Possession', value: demo.possessionText },
            { label: 'RERA', value: demo.reraNumber },
          ],
          overview: {
            heading: 'Project Overview',
            title: demo.title,
            description: demo.description,
            images: [demo.image],
            highlights: [],
          },
          gallery: {
            heading: 'Gallery',
            title: 'Photos & Media',
            description: '',
            images: [demo.image],
          },
          amenities: {
            heading: 'Amenities',
            title: 'Designed for everyday comfort',
            items: ['Clubhouse', 'Swimming Pool', 'Landscaped Garden', 'Fitness Centre'].map(
              (name) => ({ name, image: '', description: '' })
            ),
          },
          contact: {
            heading: 'Contact Us',
            title: 'Schedule a Visit',
            phone: '+91 99999 99999',
            email: 'contactus@zvisory.com',
          },
        },
      },
      { upsert: true, new: true, runValidators: true }
    );

    if (existing) updated += 1;
    else created += 1;
  }

  const demoCount = await Project.countDocuments({
    city: CITY,
    status: 'published',
    slug: { $regex: '^demo-' },
  });

  console.log('Demo seed complete.');
  console.log(`Created: ${created}, updated: ${updated}`);
  console.log(`Demo projects for ${CITY}: ${demoCount} (expected 9)`);
  process.exit(0);
}

seed().catch((err) => {
  console.error('Demo seed failed:', err);
  process.exit(1);
});

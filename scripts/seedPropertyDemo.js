import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../zvisory-web/.env.local') });

import connectDB from '../config/dbConnection.js';
import Project from '../models/project.model.js';
import ProjectDetail from '../models/projectDetail.model.js';

const DEMO_PROJECTS = [
  {
    project: {
      title: 'K Raheja Modern Vivarea',
      slug: 'demo-raheja-modern-vivarea-mumbai',
      keywords: ['raheja modern vivarea', 'raheja mahalaxmi', 'luxury apartments south mumbai'],
      secondaryKeywords: ['sea view flats mumbai', 'ultra luxury residences mahalaxmi'],
      developer: 'K Raheja Corp Homes',
      city: 'Mumbai',
      microMarket: 'Mahalaxmi',
      location: 'Mahalaxmi, South Mumbai',
      categories: ['Ultra Luxury', 'High Rise', 'Sea Facing'],
      propertyType: 'Apartments',
      startingPrice: '₹ 2.36 Cr - 3.8 Cr*',
      priceNumeric: 23600000,
      priceMaxNumeric: 38000000,
      unitConfigurations: ['3 BHK', '4 BHK'],
      unitSizes: '1,850 - 3,200 Sq.Ft.',
      landArea: '4.5 Acres',
      totalUnits: '240 Units',
      elevation: '2 Towers (G+42 Floors)',
      launchStatus: 'Pre Launch',
      possessionText: 'Dec 2028',
      possessionDate: new Date('2028-12-31'),
      paymentPlan: '10 : 70 : 20 Plan',
      reraNumber: 'PRM/KA/RERA/1251/446/PR/300924/007105',
      reraUrl: 'https://maharera.maharashtra.gov.in',
      cardBanner: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1400&q=80',
      bannerUrl: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1600&q=80',
      shortDescription: 'Modern Vivarea represents the pinnacle of luxury living in South Mumbai with uninterrupted Racecourse and Arabian Sea views.',
      status: 'published',
      featured: true,
      isOnHomeCarousel: true,
      isFlagshipProject: true,
      seo: {
        title: 'K Raheja Modern Vivarea Mahalaxmi Mumbai | Zvisory',
        description: 'Explore K Raheja Modern Vivarea in Mahalaxmi, South Mumbai. 3 & 4 BHK ultra-luxury residences with bespoke lifestyle amenities.',
        keywords: 'K Raheja Modern Vivarea, Mahalaxmi Mumbai Luxury Apartments, 3 BHK South Mumbai',
        ogTitle: 'K Raheja Modern Vivarea Mahalaxmi | Ultra Luxury Residences',
        ogDescription: 'Experience iconic high-rise living by K Raheja Corp in South Mumbai. Official brochures, floor plans & prices.',
        ogImage: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1400&q=80',
      },
    },
    details: {
      detailSpecs: [
        { label: 'Unit Typology', value: '3 & 4 BHK Ultra-Luxury' },
        { label: 'Starting Price', value: '₹ 2.36 Cr*' },
        { label: 'Unit Sizes', value: '1,850 - 3,200 Sq.Ft.' },
        { label: 'Location', value: 'Mahalaxmi, South Mumbai' },
        { label: 'Land Parcel', value: '4.5 Acres Landscaped' },
        { label: 'Tower Elevation', value: '2 Towers | G+42 Storeys' },
      ],
      detailSpecsImage: 'https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1200&q=80',
      overview: {
        heading: 'Project Overview',
        title: 'Bespoke Luxury Overlooking the Mahalaxmi Racecourse',
        description: 'K Raheja Modern Vivarea is an architectural landmark offering panoramic vistas of the Arabian Sea and the lush Mahalaxmi Racecourse. Designed for connoisseurs of fine living, each residence features expansive wrap-around sundecks, double-height living spaces, imported marble flooring, and intelligent home automation. The community features a multi-tiered clubhouse, infinity-edge swimming pool, wellness spa, and curated private concierge services.',
        images: [
          'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
          'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80',
        ],
        highlights: [
          { label: 'Sea & Racecourse View' },
          { label: '4.5 Acres Luxury' },
          { label: 'Private Sky Club' },
          { label: 'Mahalaxmi Prime' },
        ],
      },
      amenities: {
        heading: 'World-Class Amenities',
        title: 'Designed to Meet the Highest International Criteria',
        items: [
          { name: 'Sky Club & Lounge', image: 'https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=600&q=80', description: 'Exclusive rooftop lounge with city skyline views' },
          { name: 'Olympic-Length Infinity Pool', image: 'https://images.unsplash.com/photo-1576013551627-0cc20b96c2a7?auto=format&fit=crop&w=600&q=80', description: 'Temperature-controlled lap pool with heated jacuzzi' },
          { name: 'State-of-the-Art Gymnasium', image: 'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=600&q=80', description: 'Equipped by Technogym with private personal trainer pods' },
          { name: 'Private Screening Theatre', image: 'https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?auto=format&fit=crop&w=600&q=80', description: 'Dolby Atmos acoustic 24-seater cinema' },
          { name: 'Tennis & Squash Courts', image: 'https://images.unsplash.com/photo-1595435934249-5df7ed86e1c0?auto=format&fit=crop&w=600&q=80', description: 'Championship grade hard courts with floodlights' },
          { name: 'Holistic Spa & Sauna', image: 'https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=600&q=80', description: 'Ayurvedic treatments, aroma therapy and steam suites' },
        ],
      },
      floorPlans: {
        heading: 'Floor Plans & Layouts',
        title: 'Sophisticated, Spacious and Efficient Living Spaces',
        plans: [
          { name: '3 BHK Grande', value: '1,850 Sq.Ft. Carpet', basePrice: '₹ 2.36 Cr*', image: 'https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1000&q=80' },
          { name: '4 BHK Royale', value: '2,650 Sq.Ft. Carpet', basePrice: '₹ 3.25 Cr*', image: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1000&q=80' },
          { name: '4 BHK Duplex Penthouse', value: '3,200 Sq.Ft. Carpet', basePrice: '₹ 3.80 Cr*', image: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1000&q=80' },
        ],
      },
      gallery: {
        heading: 'Visual Gallery',
        title: 'Experience The Architecture & Surroundings',
        description: 'Immerse yourself in authentic renders and actual site photography of K Raheja Modern Vivarea.',
        images: [
          'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1400&q=80',
          'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=80',
          'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1400&q=80',
          'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=80',
          'https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?auto=format&fit=crop&w=1400&q=80',
        ],
      },
      locationAdvantages: {
        heading: 'Strategic Connectivity',
        title: 'Effortless Access Across Mumbai Prime Hubs',
        categories: [
          { category: 'Hospitals', items: ['Wockhardt Super Speciality Hospital (1.2 km)', 'Jaslok Hospital & Research Centre (3.5 km)', 'Breach Candy Hospital (4.2 km)'] },
          { category: 'Schools & Colleges', items: ['The Cathedral and John Connon School (6 km)', 'Bombay International School (4.8 km)', 'Jai Hind College (6.5 km)'] },
          { category: 'Business Districts', items: ['Lower Parel Commercial Hub / One World Center (2.0 km)', 'Bandra Kurla Complex (BKC) via Coastal Road (18 mins)', 'Nariman Point Financial Centre (20 mins)'] },
          { category: 'Retail & Recreation', items: ['Palladium & Phoenix High Street (1.8 km)', 'Willingdon Sports Club (1.0 km)', 'Mahalaxmi Racecourse (Adjacent)'] },
        ],
      },
      documents: [
        { name: 'Modern Vivarea Brochure', type: 'PDF', size: '3.4 MB', url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf' },
        { name: 'RERA Certification', type: 'PDF', size: '1.2 MB', url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf' },
        { name: 'Master Layout Plan', type: 'PDF', size: '2.1 MB', url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf' },
        { name: 'Payment Schedule', type: 'PDF', size: '840 KB', url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf' },
      ],
      vrPreviewImage: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
      faqs: [
        { question: 'What is the exact location of K Raheja Modern Vivarea?', answer: 'The project is situated in Mahalaxmi, South Mumbai, overlooking the historic Mahalaxmi Racecourse with direct connectivity to Lower Parel and Worli.' },
        { question: 'What are the available configurations and unit sizes?', answer: 'It offers 3 BHK and 4 BHK luxury residences and exclusive penthouses ranging from 1,850 to 3,200 sq.ft. carpet area.' },
        { question: 'Is the project approved by MahaRERA?', answer: 'Yes, the project is officially registered under MahaRERA registration number PRM/KA/RERA/1251/446/PR/300924/007105.' },
        { question: 'What payment plans are offered for pre-launch buyers?', answer: 'Special construction-linked and milestone plans including a 10:70:20 payment structure are available during the pre-launch phase.' },
      ],
      contact: {
        heading: 'Schedule a Private Preview',
        title: 'Experience the Show Residence & Sky Lounge',
        locationMapUrl: 'https://maps.google.com/maps?q=Mahalaxmi+Mumbai&t=&z=13&ie=UTF8&iwloc=&output=embed',
        phone: '+91 99999 99999',
        email: 'contactus@zvisory.com',
      },
    },
  },
  {
    project: {
      title: 'Birla Pravaah',
      slug: 'demo-birla-pravaah-gurugram',
      keywords: ['birla pravaah', 'birla estates gurgaon', 'sector 71 gurugram'],
      secondaryKeywords: ['luxury floors spr gurgaon', 'birla pravaah price'],
      developer: 'Birla Estates',
      city: 'Gurugram',
      microMarket: 'Sector 71',
      location: 'Southern Peripheral Road, Sector 71, Gurugram',
      categories: ['Luxury', 'Gated Community', 'Low Density'],
      propertyType: 'Apartments',
      startingPrice: '₹ 3.50 Cr - 5.20 Cr*',
      priceNumeric: 35000000,
      priceMaxNumeric: 52000000,
      unitConfigurations: ['3 BHK', '4 BHK'],
      unitSizes: '2,200 - 3,400 Sq.Ft.',
      landArea: '13.2 Acres',
      totalUnits: '480 Units',
      elevation: '4 Iconic Towers (G+36 Floors)',
      launchStatus: 'New Launch',
      possessionText: 'June 2029',
      possessionDate: new Date('2029-06-30'),
      paymentPlan: '20 : 80 Subvention Scheme',
      reraNumber: 'GGM/1006/738/2025/109',
      reraUrl: 'https://haryanarera.gov.in',
      cardBanner: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=80',
      bannerUrl: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1600&q=80',
      shortDescription: 'Birla Pravaah brings biophilic architecture, IGBC Platinum pre-certification, and lavish lifestyle pavilions to Sector 71 SPR, Gurugram.',
      status: 'published',
      featured: true,
      isOnHomeCarousel: true,
      isFlagshipProject: true,
      seo: {
        title: 'Birla Pravaah Sector 71 Gurugram | Zvisory',
        description: 'Birla Pravaah on Southern Peripheral Road, Gurugram. 3 & 4 BHK sustainable luxury residences by Birla Estates.',
        keywords: 'Birla Pravaah Gurugram, Sector 71 Luxury Apartments, SPR Gurgaon Projects',
        ogTitle: 'Birla Pravaah Sector 71 | Premium Residences by Birla Estates',
        ogDescription: 'Experience biophilic luxury living in Sector 71 Gurugram with unmatched connectivity to Golf Course Ext Road.',
        ogImage: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=80',
      },
    },
    details: {
      detailSpecs: [
        { label: 'Unit Typology', value: '3 & 4 BHK Air-Conditioned Residences' },
        { label: 'Starting Price', value: '₹ 3.50 Cr*' },
        { label: 'Unit Sizes', value: '2,200 - 3,400 Sq.Ft.' },
        { label: 'Location', value: 'Sector 71, Southern Peripheral Road, Gurugram' },
        { label: 'Land Parcel', value: '13.2 Lush Acres' },
        { label: 'Clubhouse Area', value: '65,000 Sq.Ft. Clubhouse' },
      ],
      overview: {
        heading: 'Project Overview',
        title: 'Where Sustainable Elegance Meets Modern Architecture',
        description: 'Birla Pravaah is an IGBC Platinum pre-certified residential enclave located right on the Southern Peripheral Road (SPR) in Gurugram. Envisioned by globally renowned architects, the project blends biophilic landscaping, green podiums, and expansive glass facades with world-class clubhouse experiences.',
        images: [
          'https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1200&q=80',
          'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=80',
        ],
        highlights: [
          { label: 'SPR Prime Corridor' },
          { label: 'IGBC Platinum' },
          { label: '65K Sq.Ft. Club' },
          { label: 'Low Density Living' },
        ],
      },
      amenities: {
        heading: 'Resort-Style Amenities',
        title: 'Over 50 Curated Indoor and Outdoor Experiences',
        items: [
          { name: 'Grand 65,000 Sq.Ft Clubhouse', image: 'https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=600&q=80', description: 'Five-star recreational clubhouse with banquet facilities' },
          { name: 'Lagoon Swimming Pool', image: 'https://images.unsplash.com/photo-1576013551627-0cc20b96c2a7?auto=format&fit=crop&w=600&q=80', description: 'Tropical themed pool with sunken sunbeds' },
          { name: 'Cricket Practice Nets', image: 'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?auto=format&fit=crop&w=600&q=80', description: 'Automated bowling machines with synthetic pitch' },
          { name: 'Badminton & Squash Arena', image: 'https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?auto=format&fit=crop&w=600&q=80', description: 'Wooden flooring indoor multipurpose sports complex' },
          { name: 'Kids Aqua Park & Play Zone', image: 'https://images.unsplash.com/photo-1566737236500-c8ac43014a67?auto=format&fit=crop&w=600&q=80', description: 'Safe splash pads and climbing walls' },
          { name: 'Co-Working Business Lounge', image: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=600&q=80', description: 'High-speed fiber connectivity, meeting rooms and cafe' },
        ],
      },
      floorPlans: {
        heading: 'Floor Plans',
        title: 'Thoughtfully Designed Efficient Floor Layouts',
        plans: [
          { name: '3 BHK + Utility', value: '2,200 Sq.Ft.', basePrice: '₹ 3.50 Cr*', image: 'https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1000&q=80' },
          { name: '4 BHK + Lounge', value: '2,850 Sq.Ft.', basePrice: '₹ 4.40 Cr*', image: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1000&q=80' },
          { name: '4 BHK Presidential', value: '3,400 Sq.Ft.', basePrice: '₹ 5.20 Cr*', image: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1000&q=80' },
        ],
      },
      gallery: {
        heading: 'Gallery',
        title: 'Architectural Splendor & Lifestyle Spaces',
        description: 'Explore the high-resolution architectural walkthrough of Birla Pravaah.',
        images: [
          'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=80',
          'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1400&q=80',
          'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=80',
          'https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?auto=format&fit=crop&w=1400&q=80',
        ],
      },
      locationAdvantages: {
        heading: 'Connectivity & Neighbourhood',
        title: 'Seamless Access to Cyber City & NH-48',
        categories: [
          { category: 'Hospitals', items: ['Medanta The Medicity (10 mins)', 'Artemis Hospital (12 mins)', 'Fortis Memorial Research Institute (15 mins)'] },
          { category: 'Schools', items: ['St. Xavier’s High School (5 mins)', 'DPS International Sector 70 (6 mins)', 'Heritage Xperiential School (14 mins)'] },
          { category: 'Offices & Tech Parks', items: ['Vatika Business Park (5 mins)', 'Cyber City Gurugram (20 mins via NH-48)', 'Golf Course Road Hub (12 mins)'] },
          { category: 'Shopping Malls', items: ['Airia Mall (7 mins)', 'WorldMark Sector 65 (10 mins)', 'Ambience Mall (22 mins)'] },
        ],
      },
      documents: [
        { name: 'Birla Pravaah Brochure', type: 'PDF', size: '2.8 MB', url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf' },
        { name: 'RERA Certification', type: 'PDF', size: '1.2 MB', url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf' },
        { name: 'Site Master Plan', type: 'PDF', size: '1.9 MB', url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf' },
        { name: 'Price Sheet', type: 'PDF', size: '650 KB', url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf' },
      ],
      vrPreviewImage: 'https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1200&q=80',
      faqs: [
        { question: 'What is the RERA registration number for Birla Pravaah?', answer: 'The RERA registration number is GGM/1006/738/2025/109 approved by HRERA Gurugram.' },
        { question: 'What is the possession timeline?', answer: 'Possession is slated for June 2029 with phase-wise progress tracking.' },
        { question: 'How close is Birla Pravaah to Golf Course Extension Road?', answer: 'The project is under 7 minutes drive from Golf Course Extension Road via the newly widened SPR corridor.' },
      ],
      contact: {
        heading: 'Contact Project Advisor',
        title: 'Book a Personal Site Visit',
        locationMapUrl: 'https://maps.google.com/maps?q=Sector+71+Gurugram&t=&z=13&ie=UTF8&iwloc=&output=embed',
        phone: '+91 99999 99999',
        email: 'contactus@zvisory.com',
      },
    },
  },
  {
    project: {
      title: 'DLF Midtown',
      slug: 'demo-dlf-midtown-delhi',
      keywords: ['dlf midtown', 'dlf midtown moti nagar', 'luxury apartments delhi'],
      secondaryKeywords: ['dlf one midtown new delhi', 'dlf projects west delhi'],
      developer: 'DLF',
      city: 'Delhi',
      microMarket: 'Moti Nagar',
      location: 'Shivaji Marg, Moti Nagar, New Delhi',
      categories: ['Luxury', 'Urban Living', 'Central Delhi'],
      propertyType: 'Apartments',
      startingPrice: '₹ 4.10 Cr - 7.50 Cr*',
      priceNumeric: 41000000,
      priceMaxNumeric: 75000000,
      unitConfigurations: ['2 BHK', '3 BHK', '4 BHK'],
      unitSizes: '1,750 - 3,100 Sq.Ft.',
      landArea: '5.5 Acres',
      totalUnits: '913 Units',
      elevation: '4 Majestic Towers (G+39 Floors)',
      launchStatus: 'Under Construction',
      possessionText: 'March 2027',
      possessionDate: new Date('2027-03-31'),
      paymentPlan: 'Construction Linked Payment Plan',
      reraNumber: 'DLRERA2021P0007',
      cardBanner: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=80',
      bannerUrl: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1600&q=80',
      shortDescription: 'DLF Midtown is a landmark high-rise development in Central Delhi surrounded by 128 acres of preserved green acreage.',
      status: 'published',
      featured: true,
      isOnHomeCarousel: false,
      isFlagshipProject: true,
      seo: {
        title: 'DLF One Midtown Moti Nagar New Delhi | Zvisory',
        description: 'Explore DLF One Midtown in Shivaji Marg, Moti Nagar, Central Delhi. 2, 3 & 4 BHK luxury residences surrounded by 128 acres of lush greens.',
        keywords: 'DLF Midtown, DLF One Midtown Delhi, Luxury Apartments Moti Nagar Delhi',
        ogTitle: 'DLF One Midtown Delhi | Iconic Residences by DLF',
        ogDescription: 'Experience central luxury with breathtaking views and 45,000 sq.ft. of club amenities at DLF One Midtown.',
        ogImage: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=80',
      },
    },
    details: {
      detailSpecs: [
        { label: 'Unit Typology', value: '2, 3 & 4 BHK Air-Conditioned' },
        { label: 'Starting Price', value: '₹ 4.10 Cr*' },
        { label: 'Unit Sizes', value: '1,750 - 3,100 Sq.Ft.' },
        { label: 'Location', value: 'Shivaji Marg, Moti Nagar, New Delhi' },
        { label: 'Green Acreage', value: 'Adjacent to 128 Acres DDA Park' },
        { label: 'Clubhouse Area', value: '45,000 Sq.Ft. Luxury Club' },
      ],
      overview: {
        heading: 'Project Overview',
        title: 'A Green Oasis in the Very Heart of New Delhi',
        description: 'DLF Midtown is an urban sanctuary nestled beside 128 acres of green expanses in Central Delhi. Featuring towering glass architecture, double-height grand arrival lobbies, expansive private decks, and a 45,000 sq.ft. clubhouse, it redefines ultra-luxury metropolitan living with unmatched metro connectivity.',
        images: [
          'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
          'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80',
        ],
      },
      amenities: {
        heading: 'Signature Club Amenities',
        title: 'Uncompromised Leisure for Every Generation',
        items: [
          { name: '45,000 Sq.Ft. Grand Clubhouse', image: 'https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=600&q=80', description: 'Curated wellness, dining and sports facilities' },
          { name: 'All-Weather Heated Swimming Pool', image: 'https://images.unsplash.com/photo-1576013551627-0cc20b96c2a7?auto=format&fit=crop&w=600&q=80', description: 'Indoor temperature-controlled pool with glass roof' },
          { name: 'Outdoor Jogging & Cycling Track', image: 'https://images.unsplash.com/photo-1552674605-db6ffd4facb5?auto=format&fit=crop&w=600&q=80', description: '1.5 km rubberised track winding through nature zones' },
          { name: 'Multi-Cuisine Fine Dining Restaurant', image: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=600&q=80', description: 'Exclusive residential cafe and alfresco dining terrace' },
        ],
      },
      floorPlans: {
        heading: 'Floor Plans',
        title: 'Elegant Layouts Designed for Maximum Natural Light',
        plans: [
          { name: '2 BHK Luxury', value: '1,750 Sq.Ft.', basePrice: '₹ 4.10 Cr*', image: 'https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1000&q=80' },
          { name: '3 BHK Grande', value: '2,300 Sq.Ft.', basePrice: '₹ 5.50 Cr*', image: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1000&q=80' },
          { name: '4 BHK Royale', value: '3,100 Sq.Ft.', basePrice: '₹ 7.50 Cr*', image: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1000&q=80' },
        ],
      },
      gallery: {
        heading: 'Gallery',
        title: 'Experience DLF One Midtown',
        description: 'Explore the serene surroundings and ultra-modern finishes of DLF Midtown.',
        images: [
          'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=80',
          'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1400&q=80',
          'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=80',
        ],
      },
      locationAdvantages: {
        heading: 'Location & Proximity',
        title: 'Central Delhi Connectivity At Your Doorstep',
        categories: [
          { category: 'Metro Stations', items: ['Moti Nagar Metro Station - Blue Line (5 mins)', 'Kirti Nagar Metro Station - Interchange (7 mins)', 'Satguru Ram Singh Marg Metro Station (3 mins)'] },
          { category: 'Hospitals', items: ['Sir Ganga Ram Hospital (15 mins)', 'Acharya Shree Bhikshu Hospital (5 mins)', 'BLK-Max Super Speciality (18 mins)'] },
          { category: 'Key Destinations', items: ['Connaught Place (18 mins)', 'Indira Gandhi International Airport (25 mins)', 'New Delhi Railway Station (20 mins)'] },
        ],
      },
      documents: [
        { name: 'DLF One Midtown Brochure', type: 'PDF', url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf' },
        { name: 'Delhi RERA Certificate', type: 'PDF', url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf' },
      ],
      faqs: [
        { question: 'What is the DLF Midtown location?', answer: 'DLF Midtown is located on Shivaji Marg, Moti Nagar in New Delhi, adjacent to 128 acres of greenery.' },
        { question: 'What are the nearest metro stations?', answer: 'Moti Nagar and Kirti Nagar metro stations are within a 5-7 minute drive.' },
        { question: 'What is the Delhi RERA number?', answer: 'The project is registered under Delhi RERA registration number DLRERA2021P0007.' },
      ],
      contact: {
        heading: 'Enquire for Priority Allotment',
        title: 'Speak with our Delhi Residential Advisory Team',
        locationMapUrl: 'https://maps.google.com/maps?q=Moti+Nagar+Delhi&t=&z=13&ie=UTF8&iwloc=&output=embed',
        phone: '+91 99999 99999',
        email: 'contactus@zvisory.com',
      },
    },
  },
  {
    project: {
      title: 'Godrej Aristocrat',
      slug: 'demo-godrej-aristocrat-gurugram',
      keywords: ['godrej aristocrat', 'godrej sector 49 gurgaon', 'luxury residences sohna road'],
      secondaryKeywords: ['godrej aristocrat price', 'forest club gurugram'],
      developer: 'Godrej Properties',
      city: 'Gurugram',
      microMarket: 'Sector 49',
      location: 'Golf Course Extension Road, Sector 49, Gurugram',
      categories: ['Luxury', 'Forest Themed', 'Eco Living'],
      propertyType: 'Apartments',
      startingPrice: '₹ 3.85 Cr - 6.20 Cr*',
      priceNumeric: 38500000,
      priceMaxNumeric: 62000000,
      unitConfigurations: ['3 BHK', '4 BHK'],
      unitSizes: '1,950 - 3,050 Sq.Ft.',
      landArea: '9.8 Acres',
      totalUnits: '520 Units',
      elevation: '3 Towers (G+32 Storeys)',
      launchStatus: 'New Launch',
      possessionText: 'December 2028',
      possessionDate: new Date('2028-12-31'),
      paymentPlan: '25 : 25 : 50 Payment Schedule',
      reraNumber: 'RC/REP/HARERA/GGM/768/500/2023/112',
      cardBanner: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1400&q=80',
      bannerUrl: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1600&q=80',
      shortDescription: 'Godrej Aristocrat introduces an integrated private forest sanctuary and a 45,000 sq.ft. Social Club to Golf Course Extension Road.',
      status: 'published',
      featured: true,
      isOnHomeCarousel: false,
      isFlagshipProject: false,
      seo: {
        title: 'Godrej Aristocrat Sector 49 Gurugram | Zvisory',
        description: 'Godrej Aristocrat on Golf Course Ext Road, Sector 49, Gurugram. 3 & 4 BHK forest-themed luxury residences with sky lounge and bespoke clubhouse.',
        keywords: 'Godrej Aristocrat, Sector 49 Gurgaon Luxury Homes, Golf Course Ext Road Projects',
        ogTitle: 'Godrej Aristocrat Sector 49 | Forest Sanctuary Residences',
        ogDescription: 'Experience tranquil forest living with world-class amenities in Sector 49 Gurugram by Godrej Properties.',
        ogImage: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1400&q=80',
      },
    },
    details: {
      detailSpecs: [
        { label: 'Unit Typology', value: '3 & 4 BHK Forest Residences' },
        { label: 'Starting Price', value: '₹ 3.85 Cr*' },
        { label: 'Unit Sizes', value: '1,950 - 3,050 Sq.Ft.' },
        { label: 'Location', value: 'Sector 49, Golf Course Extension Road, Gurugram' },
        { label: 'Green Acreage', value: '1.5 Acres Private Forest Trail' },
        { label: 'Club Experience', value: '45,000 Sq.Ft. Forest Club' },
      ],
      overview: {
        heading: 'Project Overview',
        title: 'Aristocratic Living Amidst a Curated Forest Canopy',
        description: 'Godrej Aristocrat is a masterplanned community featuring a 1.5-acre dense private forest canopy, cascading water streams, and multi-tier club pavilions. The residences feature Italian marble flooring, 11-foot clear ceiling heights, and oversized viewing decks oriented towards the Aravalli hills.',
        images: [
          'https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1200&q=80',
          'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=80',
        ],
      },
      amenities: {
        heading: 'Forest Club Amenities',
        title: 'Holistic Wellness in Harmony with Nature',
        items: [
          { name: 'Forest Pavilion & Elevated Walkway', image: 'https://images.unsplash.com/photo-1518780664697-55e3ad937233?auto=format&fit=crop&w=600&q=80', description: 'Canopy bridge overlooking natural flora' },
          { name: 'Heated Infinity Lap Pool', image: 'https://images.unsplash.com/photo-1576013551627-0cc20b96c2a7?auto=format&fit=crop&w=600&q=80', description: 'Glass-edge swimming pool overlooking the forest trail' },
          { name: 'Yoga & Meditation Pavilion', image: 'https://images.unsplash.com/photo-1506126613408-eca07ce68773?auto=format&fit=crop&w=600&q=80', description: 'Open-air zen decks surrounded by water features' },
          { name: 'Squash & Badminton Courts', image: 'https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?auto=format&fit=crop&w=600&q=80', description: 'Dual indoor courts compliant with BWF standards' },
        ],
      },
      floorPlans: {
        heading: 'Floor Plans',
        title: 'Spacious Units with Double-Height Decks',
        plans: [
          { name: '3 BHK Luxury', value: '1,950 Sq.Ft.', basePrice: '₹ 3.85 Cr*', image: 'https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1000&q=80' },
          { name: '4 BHK Royale', value: '2,650 Sq.Ft.', basePrice: '₹ 5.10 Cr*', image: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1000&q=80' },
          { name: '4 BHK Iconic Suite', value: '3,050 Sq.Ft.', basePrice: '₹ 6.20 Cr*', image: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1000&q=80' },
        ],
      },
      gallery: {
        heading: 'Gallery',
        title: 'A Glimpse into Forest Living',
        description: 'Explore the high-resolution renders and lifestyle spaces of Godrej Aristocrat.',
        images: [
          'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1400&q=80',
          'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=80',
          'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1400&q=80',
        ],
      },
      locationAdvantages: {
        heading: 'Strategic Connectivity',
        title: 'Prime Location on Golf Course Ext Road',
        categories: [
          { category: 'Hospitals', items: ['Park Hospital (3 mins)', 'Medanta Medicity (12 mins)', 'Artemis Hospital (10 mins)'] },
          { category: 'Schools', items: ['St. Xavier’s High School (4 mins)', 'Lotus Valley International (8 mins)', 'The Shri Ram School (15 mins)'] },
          { category: 'Workplaces', items: ['Spaze I-Tech Park (3 mins)', 'Universal Trade Tower (5 mins)', 'One Horizon Center (12 mins)'] },
        ],
      },
      documents: [
        { name: 'Godrej Aristocrat Digital Brochure', type: 'PDF', url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf' },
        { name: 'HRERA Registration Document', type: 'PDF', url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf' },
      ],
      faqs: [
        { question: 'What is special about Godrej Aristocrat?', answer: 'The project features an authentic 1.5-acre dense private forest canopy and an exclusive 45,000 sq.ft. Forest Club.' },
        { question: 'What is the RERA number?', answer: 'The HARERA registration number is RC/REP/HARERA/GGM/768/500/2023/112.' },
      ],
      contact: {
        heading: 'Request Private Tour',
        title: 'Connect with a Certified Godrej Advisor',
        locationMapUrl: 'https://maps.google.com/maps?q=Sector+49+Gurgaon&t=&z=13&ie=UTF8&iwloc=&output=embed',
        phone: '+91 99999 99999',
        email: 'contactus@zvisory.com',
      },
    },
  },
  {
    project: {
      title: 'Eldeco Terra And Sol',
      slug: 'demo-eldeco-terra-sol-gurugram',
      keywords: ['eldeco terra and sol', 'eldeco sector 80 gurgaon', 'residences aravalli views'],
      secondaryKeywords: ['eldeco terra sol price', 'eldeco sector 80 reviews'],
      developer: 'Eldeco',
      city: 'Gurugram',
      microMarket: 'Sector 80',
      location: 'Sector 80, NH-48 Foothills, Gurugram',
      categories: ['Luxury', 'Scenic Views', 'Aravalli Facing'],
      propertyType: 'Apartments',
      startingPrice: '₹ 2.95 Cr - 4.60 Cr*',
      priceNumeric: 29500000,
      priceMaxNumeric: 46000000,
      unitConfigurations: ['3 BHK', '4 BHK'],
      unitSizes: '2,050 - 3,150 Sq.Ft.',
      landArea: '11.5 Acres',
      totalUnits: '460 Units',
      elevation: '5 Towers (G+28 Storeys)',
      launchStatus: 'New Launch',
      possessionText: 'October 2028',
      possessionDate: new Date('2028-10-31'),
      paymentPlan: '30 : 40 : 30 Flexi Plan',
      reraNumber: 'RC/REP/HARERA/GGM/810/542/2024/38',
      cardBanner: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1400&q=80',
      bannerUrl: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1600&q=80',
      shortDescription: 'Eldeco Terra And Sol is a luxury residential development situated in Sector 80, Gurugram, offering untouched panoramic views of the Aravalli hills.',
      status: 'published',
      featured: true,
      isOnHomeCarousel: false,
      isFlagshipProject: false,
      seo: {
        title: 'Eldeco Terra And Sol Sector 80 Gurugram | Zvisory',
        description: 'Eldeco Terra And Sol in Sector 80, Gurugram. 3 & 4 BHK luxury residences with panoramic Aravalli hill views, clubhouse and resort-style living.',
        keywords: 'Eldeco Terra And Sol, Sector 80 Gurgaon Luxury Flats, Aravalli View Apartments',
        ogTitle: 'Eldeco Terra And Sol Sector 80 | Aravalli Foothills Living',
        ogDescription: 'Experience serene mountain views and contemporary clubhouse amenities at Eldeco Terra And Sol Gurugram.',
        ogImage: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1400&q=80',
      },
    },
    details: {
      detailSpecs: [
        { label: 'Unit Typology', value: '3 & 4 BHK Mountain View' },
        { label: 'Starting Price', value: '₹ 2.95 Cr*' },
        { label: 'Unit Sizes', value: '2,050 - 3,150 Sq.Ft.' },
        { label: 'Location', value: 'Sector 80, NH-48 Corridor, Gurugram' },
        { label: 'Land Parcel', value: '11.5 Acres Enclave' },
        { label: 'View Angle', value: '180-Degree Aravalli Hills' },
      ],
      overview: {
        heading: 'Project Overview',
        title: 'Live at the Serene Foothills of the Aravallis',
        description: 'Eldeco Terra And Sol is a New Launch residential project by Eldeco in Sector 80, Gurugram. Perched against the scenic backdrop of the Aravalli mountains, it offers clean air, vast green open spaces, low-density cluster planning, and rapid connectivity to NH-48 and Cyber City.',
        images: [
          'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
          'https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1200&q=80',
        ],
      },
      amenities: {
        heading: 'Amenities & Leisure',
        title: 'Curated for Active, Tranquil Living',
        items: [
          { name: 'Hill View Infinity Pool', image: 'https://images.unsplash.com/photo-1576013551627-0cc20b96c2a7?auto=format&fit=crop&w=600&q=80', description: 'Overlooking the picturesque Aravalli range' },
          { name: 'Aroma Gardens & Reflexology Trail', image: 'https://images.unsplash.com/photo-1585320806297-9794b3e4eeae?auto=format&fit=crop&w=600&q=80', description: 'Botanical walk with calming herbs' },
          { name: 'Multi-Tier Clubhouse & Cafe', image: 'https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=600&q=80', description: 'Fully equipped recreation hub' },
          { name: 'Tennis & Basketball Courts', image: 'https://images.unsplash.com/photo-1595435934249-5df7ed86e1c0?auto=format&fit=crop&w=600&q=80', description: 'Multi-sport outdoor facilities' },
        ],
      },
      floorPlans: {
        heading: 'Floor Plans',
        title: 'Optimized Layouts with Deep Balconies',
        plans: [
          { name: '3 BHK + Lounge', value: '2,050 Sq.Ft.', basePrice: '₹ 2.95 Cr*', image: 'https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1000&q=80' },
          { name: '4 BHK Royale', value: '2,750 Sq.Ft.', basePrice: '₹ 3.90 Cr*', image: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1000&q=80' },
          { name: '4 BHK Penthouse', value: '3,150 Sq.Ft.', basePrice: '₹ 4.60 Cr*', image: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1000&q=80' },
        ],
      },
      gallery: {
        heading: 'Gallery',
        title: 'Explore Eldeco Terra And Sol',
        description: 'Authentic 3D renders of Eldeco Terra And Sol.',
        images: [
          'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1400&q=80',
          'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1400&q=80',
          'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=80',
        ],
      },
      locationAdvantages: {
        heading: 'Strategic Connectivity',
        title: 'Directly on NH-48 Corridor',
        categories: [
          { category: 'Hospitals', items: ['Medanta Medicity (18 mins)', 'Aarvy Healthcare (8 mins)'] },
          { category: 'Hotels & Golf', items: ['ITC Grand Bharat (12 mins)', 'Karma Lakelands Golf Resort (5 mins)', 'Hyatt Regency (6 mins)'] },
          { category: 'Connectivity', items: ['NH-48 Highway (2 mins)', 'Dwarka Expressway Toll (12 mins)', 'IGI Airport (35 mins)'] },
        ],
      },
      documents: [
        { name: 'Eldeco Terra And Sol E-Brochure', type: 'PDF', url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf' },
        { name: 'HARERA Sanction Letter', type: 'PDF', url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf' },
      ],
      faqs: [
        { question: 'What is the exact location of Eldeco Terra And Sol?', answer: 'The project is situated in Sector 80, Gurugram, near NH-48 and Karma Lakelands.' },
        { question: 'What is the RERA registration number?', answer: 'The project is registered with HARERA under number RC/REP/HARERA/GGM/810/542/2024/38.' },
      ],
      contact: {
        heading: 'Schedule Site Inspection',
        title: 'Visit the Experience Centre',
        locationMapUrl: 'https://maps.google.com/maps?q=Sector+80+Gurugram&t=&z=13&ie=UTF8&iwloc=&output=embed',
        phone: '+91 99999 99999',
        email: 'contactus@zvisory.com',
      },
    },
  },
];

async function seedPropertyDemo() {
  console.log('Connecting to MongoDB...');
  await connectDB();

  let count = 0;
  for (const item of DEMO_PROJECTS) {
    const { project: projectData, details: detailsData } = item;

    // Idempotent upsert by slug
    const project = await Project.findOneAndUpdate(
      { slug: projectData.slug },
      { $set: projectData },
      { new: true, upsert: true }
    );

    if (detailsData) {
      await ProjectDetail.findOneAndUpdate(
        { projectId: project._id },
        { $set: { ...detailsData, projectId: project._id } },
        { new: true, upsert: true }
      );
    }

    console.log(`[SEED OK] Upserted demo project: ${project.title} (${project.slug})`);
    count++;
  }

  console.log(`\nSuccessfully seeded ${count} complete demo projects for testing.`);
  process.exit(0);
}

seedPropertyDemo().catch((err) => {
  console.error('Error seeding demo projects:', err);
  process.exit(1);
});

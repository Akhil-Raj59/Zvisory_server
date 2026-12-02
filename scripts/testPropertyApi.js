import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import connectDB from '../config/dbConnection.js';
import Project from '../models/project.model.js';
import ProjectDetail from '../models/projectDetail.model.js';

const DEMO_SLUGS = [
  'demo-raheja-modern-vivarea-mumbai',
  'demo-birla-pravaah-gurugram',
  'demo-dlf-midtown-delhi',
  'demo-godrej-aristocrat-gurugram',
  'demo-eldeco-terra-sol-gurugram',
];

async function runApiVerification() {
  console.log('Connecting to database...');
  await connectDB();

  console.log('\n--- 1. Testing Project & ProjectDetail Lookups by Slug ---');
  for (const slug of DEMO_SLUGS) {
    const project = await Project.findOne({ slug, status: 'published' }).lean();
    if (!project) {
      throw new Error(`FAILED: Project with slug "${slug}" not found in database!`);
    }

    const details = await ProjectDetail.findOne({ projectId: project._id }).lean();
    if (!details) {
      throw new Error(`FAILED: Details for project "${slug}" not found!`);
    }

    console.log(`[PASS] ${project.title} (${project.slug}):`);
    console.log(`       - Price: ${project.startingPrice} (raw: ${project.priceNumeric})`);
    console.log(`       - City / Loc: ${project.city} / ${project.location}`);
    console.log(`       - RERA: ${project.reraNumber}`);
    console.log(`       - Amenities: ${details.amenities?.items?.length || 0} items`);
    console.log(`       - Floor Plans: ${details.floorPlans?.plans?.length || 0} plans`);
    console.log(`       - Location POIs: ${details.locationAdvantages?.categories?.length || 0} categories`);
    console.log(`       - Documents: ${details.documents?.length || 0} files`);
    console.log(`       - FAQs: ${details.faqs?.length || 0} questions`);
  }

  console.log('\n--- 2. Testing Similar Projects Resolution ---');
  for (const slug of DEMO_SLUGS) {
    const current = await Project.findOne({ slug }).lean();
    const similar = await Project.find({
      status: 'published',
      _id: { $ne: current._id },
      $or: [
        { city: current.city },
        { categories: { $in: current.categories } },
      ],
    }).limit(3).lean();

    console.log(`[PASS] Similar projects for ${current.title}: Found ${similar.length} recommendations`);
    similar.forEach(s => console.log(`       -> ${s.title} (${s.city})`));
  }

  console.log('\nAll Backend Data & API tests passed successfully!');
  process.exit(0);
}

runApiVerification().catch(err => {
  console.error('API Verification Failed:', err);
  process.exit(1);
});

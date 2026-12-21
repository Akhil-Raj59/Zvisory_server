/**
 * Idempotent City -> Locality -> Project seed for the Zvisory test database.
 * Reads the canonical 81-row dataset and upserts Cities, Localities,
 * Developers, Projects and ProjectDetails. Safe to run again.
 *
 * Usage: node scripts/seedHierarchy.js
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import connectDB from '../config/dbConnection.js';
import { assertTargetDatabase } from './seedHelpers.js';
import { seedProjectsFromSample } from '../services/sampleProjectSeed.service.js';

async function seed() {
  await connectDB();
  assertTargetDatabase();
  console.log('Target verified. Seeding City -> Locality -> Project dataset...');

  const summary = await seedProjectsFromSample({ ensureHierarchy: true });
  console.log(`Source rows: ${summary.totalRows}`);
  console.log(`Projects created: ${summary.created}, updated: ${summary.updated}, failed: ${summary.failed}`);
  if (summary.errors.length > 0) console.log('Errors:', summary.errors);
  console.log(`Cities: ${summary.counts.cities}`);
  console.log(`Localities: ${summary.counts.localities}`);
  console.log(`Developers: ${summary.counts.developers}`);
  console.log(`Projects: ${summary.counts.projects}`);
  console.log(`ProjectDetails: ${summary.counts.projectDetails}`);

  await mongoose.disconnect();
  process.exit(0);
}

seed().catch(async (err) => {
  console.error('Hierarchy seed failed:', err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});

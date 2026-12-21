/**
 * DESTRUCTIVE test-data reset.
 *
 * Deletes only location hierarchy, project, developer and city-page data from
 * the intended Zvisory TEST database. Users, banks and leads are kept.
 *
 * Run: node scripts/resetDummyData.js --confirm-reset
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import connectDB from '../config/dbConnection.js';
import City from '../models/city.model.js';
import Locality from '../models/locality.model.js';
import Project from '../models/project.model.js';
import ProjectDetail from '../models/projectDetail.model.js';
import CityPageConfig from '../models/cityPageConfig.model.js';
import Developer from '../models/developer.model.js';
import { assertTargetDatabase } from './seedHelpers.js';

if (!process.argv.includes('--confirm-reset')) {
  console.error('Refusing to run: pass --confirm-reset to delete dummy data.');
  process.exit(1);
}

await connectDB();
assertTargetDatabase();
console.log('Target verified. Resetting location and project test data...');

const models = [ProjectDetail, Project, CityPageConfig, Locality, City, Developer];
for (const Model of models) {
  const result = await Model.deleteMany({});
  console.log(`Cleared ${Model.modelName}: ${result.deletedCount}`);
}

await mongoose.disconnect();
process.exit(0);

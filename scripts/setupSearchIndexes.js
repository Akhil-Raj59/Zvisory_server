import 'dotenv/config';
import mongoose from 'mongoose';

// Creates the Atlas Search index used by server/services/search.service.js.
// Run from the server folder: node scripts/setupSearchIndexes.js
// Use --recreate to drop and rebuild an existing index.

const INDEX_NAME = process.env.ATLAS_SEARCH_PROJECT_INDEX || 'projects_search';
const args = new Set(process.argv.slice(2));

const definition = {
  mappings: {
    dynamic: false,
    fields: {
      title: [
        { type: 'string' },
        {
          type: 'autocomplete',
          tokenization: 'edgeGram',
          minGrams: 2,
          maxGrams: 20,
          foldDiacritics: true,
        },
      ],
      slug: { type: 'string' },
      developer: [
        { type: 'string' },
        {
          type: 'autocomplete',
          tokenization: 'edgeGram',
          minGrams: 2,
          maxGrams: 20,
          foldDiacritics: true,
        },
      ],
      city: [
        { type: 'string' },
        {
          type: 'autocomplete',
          tokenization: 'edgeGram',
          minGrams: 2,
          maxGrams: 20,
          foldDiacritics: true,
        },
      ],
      location: [
        { type: 'string' },
        {
          type: 'autocomplete',
          tokenization: 'edgeGram',
          minGrams: 2,
          maxGrams: 20,
          foldDiacritics: true,
        },
      ],
      keywords: { type: 'string' },
      secondaryKeywords: { type: 'string' },
      categories: { type: 'string' },
      propertyType: { type: 'string' },
      unitConfigurations: { type: 'string' },
      launchStatus: { type: 'string' },
      status: { type: 'string' },
      cityId: { type: 'objectId' },
      localityId: { type: 'objectId' },
      priceNumeric: { type: 'number' },
      featured: { type: 'boolean' },
    },
  },
};

await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
const db = mongoose.connection.db;
const collection = db.collection('projects');

const existing = await collection.aggregate([{ $listSearchIndexes: {} }]).toArray();
const current = existing.find((item) => item.name === INDEX_NAME);

if (current && args.has('--recreate')) {
  try {
    await db.command({ dropSearchIndex: 'projects', name: INDEX_NAME });
    console.log(`Dropped existing index: ${INDEX_NAME}`);
  } catch (error) {
    console.log('drop failed:', error.message);
  }
  existing.splice(existing.indexOf(current), 1);
}

if (existing.some((item) => item.name === INDEX_NAME)) {
  console.log(`Index "${INDEX_NAME}" already exists. Status: ${current?.status || 'unknown'}`);
} else {
  const result = await db.command({
    createSearchIndexes: 'projects',
    indexes: [{ name: INDEX_NAME, definition }],
  });
  console.log(`Created index "${INDEX_NAME}":`, JSON.stringify(result.indexesCreated || result));
}

const indexes = await collection.aggregate([{ $listSearchIndexes: {} }]).toArray();
console.log(
  'projects indexes:',
  JSON.stringify(indexes.map((item) => ({ name: item.name, status: item.status, queryable: item.queryable })))
);

await mongoose.disconnect();

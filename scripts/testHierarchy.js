/**
 * Integration tests for the final City -> Locality -> Project architecture.
 * Uses the seeded Zvisory test database and removes all records it creates.
 *
 * Run: node scripts/testHierarchy.js
 */
import 'dotenv/config';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import connectDB from '../config/dbConnection.js';
import City from '../models/city.model.js';
import Locality from '../models/locality.model.js';
import Project from '../models/project.model.js';
import ProjectDetail from '../models/projectDetail.model.js';
import Developer from '../models/developer.model.js';
import CityPageConfig from '../models/cityPageConfig.model.js';
import { assertTargetDatabase } from './seedHelpers.js';
import { adminCreateCity, adminGetCities } from '../controllers/admin.city.controller.js';
import {
  adminCreateLocality,
  adminUpdateLocality,
  adminGetLocalities,
  adminDeleteLocality,
} from '../controllers/admin.locality.controller.js';
import {
  adminCreateProject,
  adminUpdateProject,
  adminGetProjects,
  adminGetReferenceData,
  adminGetStats,
} from '../controllers/admin.project.controllers.js';
import {
  getProjects,
  getProjectFilters,
  getProjectBySlug,
} from '../controllers/project.controllers.js';
import { getPublicLocalities } from '../controllers/locality.controller.js';
import { getPublicDevelopers } from '../controllers/developer.controller.js';
import { getPublicCityOverview } from '../controllers/city.controller.js';
import { adminCreateDeveloper } from '../controllers/admin.developer.controller.js';
import {
  adminBulkImportProjects,
  adminExportProjects,
} from '../controllers/admin.import.controller.js';
import { IMPORT_COLUMNS, REQUIRED_COLUMNS } from '../utils/excelImport.utils.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(SERVER_ROOT, '..');

const suffix = Date.now().toString(36);
const testCityName = `__test_city_${suffix}`;
const testCitySlug = `test-city-${suffix}`;
const testLocalityA = `__test_loc_a_${suffix}`;
const testLocalityB = `__test_loc_b_${suffix}`;
const testLocalityInactive = `__test_loc_inactive_${suffix}`;
const testLocalityEdited = `__test_loc_a_edited_${suffix}`;
const testProjectSlugs = [
  `test-hier-${suffix}-a`,
  `test-hier-${suffix}-b`,
  `test-hier-${suffix}-c`,
  `test-excel-${suffix}`,
];

const results = [];
let passed = 0;
let failed = 0;

async function callController(fn, req = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const res = {
      statusCode: 200,
      headers: {},
      body: undefined,
      buffer: undefined,
      setHeader(k, v) {
        this.headers[k] = v;
        return this;
      },
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.body = payload;
        if (!settled) {
          settled = true;
          resolve(res);
        }
        return this;
      },
      send(payload) {
        this.body = payload;
        this.buffer = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload));
        if (!settled) {
          settled = true;
          resolve(res);
        }
        return this;
      },
    };
    const next = (err) => {
      res.nextError = err;
      if (!settled) {
        settled = true;
        resolve(res);
      }
    };
    try {
      fn({ params: {}, query: {}, body: {}, ...req }, res, next);
    } catch (err) {
      next(err);
    }
  });
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    results.push({ name, pass: true });
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed += 1;
    results.push({ name, pass: false, note: err.message });
    console.log(`FAIL  ${name} -> ${err.message}`);
  }
}

let cityDoc;
let lA, lB, lInactive;
let projA, projB, projC;
let hydCity, hydLocality;
let seededDeveloper;
const cleanupIds = { projectIds: [], cityIds: [], localityIds: [], devIds: [] };

function walkFiles(dir, exts, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.next' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, exts, out);
    else if (exts.some((ext) => entry.name.endsWith(ext))) out.push(full);
  }
  return out;
}

async function cleanup() {
  const staleCities = await City.find({ name: /^__test_city_/ }).select('_id').lean();
  const cityIds = [...cleanupIds.cityIds, ...staleCities.map((c) => c._id)];
  const staleLocalities = await Locality.find({ cityId: { $in: cityIds } }).select('_id').lean();
  const localityIds = [...cleanupIds.localityIds, ...staleLocalities.map((l) => l._id)];
  const staleProjects = await Project.find({
    $or: [
      { slug: { $in: testProjectSlugs } },
      { slug: /^test-hier-/ },
      { slug: /^test-excel-/ },
      { cityId: { $in: cityIds } },
    ],
  })
    .select('_id')
    .lean();
  const projectIds = [...cleanupIds.projectIds, ...staleProjects.map((p) => p._id)];

  await ProjectDetail.deleteMany({ projectId: { $in: projectIds } });
  await Project.deleteMany({ _id: { $in: projectIds } });
  await CityPageConfig.deleteMany({ city: { $in: cityIds } });
  await Locality.deleteMany({
    $or: [{ _id: { $in: localityIds } }, { cityId: { $in: cityIds } }, { name: /^__test_loc_/ }],
  });
  await City.deleteMany({ _id: { $in: cityIds } });
  await Developer.deleteMany({
    $or: [{ _id: { $in: cleanupIds.devIds } }, { name: /^__test_dev_/ }],
  });
}

await connectDB();
assertTargetDatabase();
console.log('Target verified. Running City -> Locality -> Project integration tests...');

try {
  await cleanup();

  hydCity = await City.findOne({ slug: 'hyderabad' }).lean();
  assert(hydCity, 'Seeded Hyderabad city is required');
  hydLocality = await Locality.findOne({ cityId: hydCity._id }).lean();
  assert(hydLocality, 'Seeded Hyderabad locality is required');
  seededDeveloper = await Developer.findOne({}).lean();
  assert(seededDeveloper, 'At least one registered Developer is required');
  const existingProjectCount = await Project.countDocuments();
  const importedRowCount = existingProjectCount + 4; // three test projects + one imported project

  const projectPayload = (slug, title, localityId, cityId = cityDoc._id, extra = {}) => ({
    title,
    slug,
    developer: seededDeveloper.name,
    cityId: String(cityId),
    localityId: String(localityId),
    propertyType: 'High Rise',
    launchStatus: 'New Launch',
    startingPrice: '₹2.10 Cr onwards',
    priceNumeric: 21000000,
    status: 'published',
    featured: true,
    categories: ['Luxury'],
    ...extra,
  });

  await test('1. Create a City (admin)', async () => {
    const res = await callController(adminCreateCity, {
      body: { name: testCityName, slug: testCitySlug, state: 'Telangana', status: 'published', isFeatured: false },
    });
    assert(res.statusCode === 201, `expected 201, got ${res.statusCode} ${res.nextError?.message || ''}`);
    assert(res.body?.success && res.body.data?._id, 'city response missing id');
    cityDoc = res.body.data;
    cleanupIds.cityIds.push(cityDoc._id);
  });

  await test('2. Create active/inactive Localities under the City', async () => {
    const create = async (name, slug, isFeatured, displayOrder, isActive = true) => {
      const res = await callController(adminCreateLocality, {
        body: { name, slug, cityId: String(cityDoc._id), isFeatured, displayOrder, isActive },
      });
      assert(res.statusCode === 201, `create locality ${name} failed: ${res.statusCode} ${res.nextError?.message || ''}`);
      cleanupIds.localityIds.push(res.body.data._id);
      return res.body.data;
    };
    lA = await create(testLocalityA, `test-loc-a-${suffix}`, true, 0);
    lB = await create(testLocalityB, `test-loc-b-${suffix}`, true, 1);
    lInactive = await create(testLocalityInactive, `test-loc-inactive-${suffix}`, false, 2, false);
    assert(String(lA.cityId) === String(cityDoc._id), 'locality cityId mismatch');
  });

  await test('3. Reject locality creation without a valid City', async () => {
    const res = await callController(adminCreateLocality, {
      body: { name: `__test_loc_bad_${suffix}`, slug: `test-loc-bad-${suffix}`, cityId: String(new mongoose.Types.ObjectId()) },
    });
    assert(res.nextError?.statusCode === 400, 'locality with non-existent city must be rejected');
  });

  await test('4. Edit Locality name, slug and display order', async () => {
    const res = await callController(adminUpdateLocality, {
      params: { id: String(lA._id) },
      body: { name: testLocalityEdited, slug: `test-loc-a-edited-${suffix}`, displayOrder: 5, isFeatured: true },
    });
    assert(res.statusCode === 200, `update locality failed: ${res.statusCode} ${res.nextError?.message || ''}`);
    assert(res.body.data.name === testLocalityEdited, 'locality name not updated');
    assert(res.body.data.displayOrder === 5, 'locality displayOrder not updated');
    lA = res.body.data;
  });

  await test('5. Create a Project using a valid City + Locality', async () => {
    const resA = await callController(adminCreateProject, {
      body: projectPayload(testProjectSlugs[0], '__Test Project A', lA._id),
    });
    assert(resA.statusCode === 201, `create A failed: ${resA.statusCode} ${resA.nextError?.message || ''}`);
    projA = resA.body.data;
    cleanupIds.projectIds.push(projA._id);

    const resB = await callController(adminCreateProject, {
      body: projectPayload(testProjectSlugs[1], '__Test Project B', lA._id),
    });
    assert(resB.statusCode === 201, `create B failed: ${resB.statusCode} ${resB.nextError?.message || ''}`);
    projB = resB.body.data;
    cleanupIds.projectIds.push(projB._id);

    const resC = await callController(adminCreateProject, {
      body: projectPayload(testProjectSlugs[2], '__Test Project C', lB._id),
    });
    assert(resC.statusCode === 201, `create C failed: ${resC.statusCode} ${resC.nextError?.message || ''}`);
    projC = resC.body.data;
    cleanupIds.projectIds.push(projC._id);

    const stored = await Project.findById(projA._id).lean();
    assert(String(stored.cityId) === String(cityDoc._id), 'stored cityId mismatch');
    assert(String(stored.localityId) === String(lA._id), 'stored localityId mismatch');
    assert(stored.city === testCityName, 'canonical city name must be stored');
    assert(stored.location === `${testLocalityEdited}, ${testCityName}`, `location mismatch: ${stored.location}`);
    assert(stored.microMarket === undefined && stored.microMarketId === undefined, 'project must not store markets');
  });

  await test('6. Reject invalid City + Locality combinations', async () => {
    const wrongCity = await callController(adminCreateProject, {
      body: projectPayload(`test-hier-${suffix}-wrong-city`, '__Test Wrong City', lB._id, hydCity._id),
    });
    assert(wrongCity.nextError?.statusCode === 400, 'locality from another city must be rejected');
    assert(/does not belong/i.test(wrongCity.nextError.message), `unexpected error: ${wrongCity.nextError?.message}`);

    const inactiveLoc = await callController(adminCreateProject, {
      body: projectPayload(`test-hier-${suffix}-inactive-loc`, '__Test Inactive Loc', lInactive._id),
    });
    assert(inactiveLoc.nextError?.statusCode === 400, 'inactive locality must be rejected');
    assert(/inactive/i.test(inactiveLoc.nextError.message), `unexpected error: ${inactiveLoc.nextError?.message}`);

    const fakeId = new mongoose.Types.ObjectId();
    const missingLoc = await callController(adminCreateProject, {
      body: projectPayload(`test-hier-${suffix}-missing-loc`, '__Test Missing Loc', fakeId),
    });
    assert(missingLoc.nextError?.statusCode === 400, 'non-existent locality must be rejected');

    const noLoc = await callController(adminCreateProject, {
      body: { title: '__Test No Loc', slug: `test-hier-${suffix}-noloc`, developer: seededDeveloper.name, cityId: String(cityDoc._id) },
    });
    assert(noLoc.nextError?.statusCode === 400, 'project without locality must be rejected');
  });

  await test('7. Edit Project and change Locality/City', async () => {
    const res1 = await callController(adminUpdateProject, {
      params: { id: String(projA._id) },
      body: { localityId: String(lB._id) },
    });
    assert(res1.statusCode === 200, `update locality failed: ${res1.statusCode} ${res1.nextError?.message || ''}`);
    assert(String(res1.body.data.localityId) === String(lB._id), 'updated localityId missing');
    assert(res1.body.data.locality === testLocalityB, 'updated locality name missing');

    const bad = await callController(adminUpdateProject, {
      params: { id: String(projB._id) },
      body: { cityId: String(hydCity._id) },
    });
    assert(bad.nextError?.statusCode === 400, 'changing city while keeping another city locality must be rejected');

    const res2 = await callController(adminUpdateProject, {
      params: { id: String(projA._id) },
      body: { cityId: String(hydCity._id), localityId: String(hydLocality._id) },
    });
    assert(res2.statusCode === 200, `update city failed: ${res2.statusCode} ${res2.nextError?.message || ''}`);
    assert(res2.body.data.city === 'Hyderabad', 'updated city name mismatch');
    assert(res2.body.data.locality === hydLocality.name, 'updated locality name mismatch');
    const stored = await Project.findById(projA._id).lean();
    assert(String(stored.cityId) === String(hydCity._id), 'stored cityId not updated');
    assert(String(stored.localityId) === String(hydLocality._id), 'stored localityId not updated');
  });

  await test('8. Public search/filter by City, Locality, Developer and keyword', async () => {
    const cityRes = await callController(getProjects, { query: { city: testCityName, limit: '50' } });
    const citySlugs = cityRes.body.data.map((p) => p.slug);
    assert(cityRes.statusCode === 200 && citySlugs.includes(testProjectSlugs[1]) && citySlugs.includes(testProjectSlugs[2]), 'city filter missing test projects');

    const locRes = await callController(getProjects, { query: { locality: testLocalityB, limit: '50' } });
    assert(locRes.body.data.some((p) => p.slug === testProjectSlugs[2]), 'locality filter missing project C');

    const devRes = await callController(getProjects, { query: { developer: seededDeveloper.name, limit: '100' } });
    assert(devRes.body.data.some((p) => p.slug === testProjectSlugs[1]), 'developer filter missing test project');

    const comboRes = await callController(getProjects, {
      query: { city: testCityName, locality: testLocalityB, limit: '50' },
    });
    assert(comboRes.body.total === 1 && comboRes.body.data[0].slug === testProjectSlugs[2], `combined filter expected C, got ${comboRes.body.total}`);

    const keywordRes = await callController(getProjects, { query: { q: testLocalityB, limit: '50' } });
    assert(keywordRes.body.data.some((p) => p.slug === testProjectSlugs[2]), 'keyword search by locality name failed');

    const filtersRes = await callController(getProjectFilters);
    assert(filtersRes.body.data.localities.includes(testLocalityB), 'filter options missing locality');
    assert(!('microMarkets' in filtersRes.body.data), 'filter options must not expose markets');

    const slugRes = await callController(getProjectBySlug, { params: { slug: testProjectSlugs[1] } });
    assert(slugRes.statusCode === 200 && slugRes.body.data.title === '__Test Project B', 'public project detail failed');
  });

  await test('9. Admin project listing pagination returns all records (not capped at 30)', async () => {
    const first = await callController(adminGetProjects, { query: { page: '1', limit: '30' } });
    assert(first.statusCode === 200, 'admin project listing failed');
    assert(first.body.total >= existingProjectCount + 3, `expected total >= ${existingProjectCount + 3}, got ${first.body.total}`);
    const totalPages = Math.ceil(first.body.total / 30);
    const seen = new Set();
    for (let p = 1; p <= totalPages; p += 1) {
      const res = await callController(adminGetProjects, { query: { page: String(p), limit: '30' } });
      assert(res.statusCode === 200, `page ${p} failed`);
      for (const item of res.body.data || []) seen.add(String(item._id));
    }
    assert(seen.size === first.body.total, `pagination returned ${seen.size} unique projects, expected ${first.body.total}`);
    assert(first.body.total > 30, `expected more than 30 projects, got ${first.body.total}`);
  });

  await test('10. Admin project filters: city, locality and developer', async () => {
    const locRes = await callController(adminGetProjects, { query: { locality: testLocalityB, limit: '100' } });
    assert(locRes.statusCode === 200 && locRes.body.data.some((p) => p.slug === testProjectSlugs[2]), 'admin locality filter failed');
    const devRes = await callController(adminGetProjects, { query: { developer: seededDeveloper.name, search: '__Test Project B', limit: '100' } });
    assert(devRes.statusCode === 200 && devRes.body.data.some((p) => p.slug === testProjectSlugs[1]), 'admin developer filter failed');
    const cityRes = await callController(adminGetProjects, { query: { city: testCityName, limit: '100' } });
    assert(cityRes.statusCode === 200 && cityRes.body.total === 2, `admin city filter expected 2, got ${cityRes.body.total}`);
  });

  await test('11. Dashboard counts match live DB counts', async () => {
    const res = await callController(adminGetStats);
    assert(res.statusCode === 200, 'admin stats failed');
    const stats = res.body.data;
    const [
      totalProjects, published, totalCities, publishedCities, totalLocalities, activeLocalities, totalDevs,
    ] = await Promise.all([
      Project.countDocuments(),
      Project.countDocuments({ status: 'published' }),
      City.countDocuments(),
      City.countDocuments({ status: 'published' }),
      Locality.countDocuments(),
      Locality.countDocuments({ isActive: true }),
      Developer.countDocuments(),
    ]);
    assert(stats.projects.total === totalProjects, `projects total mismatch: ${stats.projects.total} vs ${totalProjects}`);
    assert(stats.projects.published === published, `published mismatch: ${stats.projects.published} vs ${published}`);
    assert(stats.cityStats.total === totalCities && stats.cities === totalCities, 'city count mismatch');
    assert(stats.cityStats.published === publishedCities, 'published city count mismatch');
    assert(stats.localityStats.total === totalLocalities && stats.localities === totalLocalities, 'locality count mismatch');
    assert(stats.localityStats.active === activeLocalities, 'active locality count mismatch');
    assert(stats.developerStats.total === totalDevs && stats.developers === totalDevs, 'developer count mismatch');
    assert(Array.isArray(stats.projectsByCity) && stats.projectsByCity.some((c) => c._id === 'Hyderabad'), 'projectsByCity missing Hyderabad');
  });

  await test('12. Admin city, locality and developer listings expose live counts', async () => {
    const citiesRes = await callController(adminGetCities, { query: { limit: '100' } });
    assert(citiesRes.statusCode === 200, 'admin cities failed');
    const testCityRow = citiesRes.body.data.find((c) => String(c._id) === String(cityDoc._id));
    assert(testCityRow, 'test city missing from admin cities');
    assert(testCityRow.localityCount === 3, `test city localityCount expected 3, got ${testCityRow.localityCount}`);
    assert(testCityRow.projectCount === 2, `test city projectCount expected 2, got ${testCityRow.projectCount}`);

    const locRes = await callController(adminGetLocalities, { query: { city: String(cityDoc._id) } });
    assert(locRes.statusCode === 200 && locRes.body.count === 3, `admin localities count expected 3, got ${locRes.body.count}`);
    assert(locRes.body.data.find((l) => l.name === testLocalityB)?.projectCount === 1, 'locality live projectCount mismatch');

    const devRes = await callController(getPublicDevelopers, { query: { limit: '100' } });
    assert(devRes.statusCode === 200 && devRes.body.data.some((d) => d.name === seededDeveloper.name), 'public developers missing seeded developer');
  });

  await test('13. Homepage localities and City Page use real Locality data', async () => {
    const locRes = await callController(getPublicLocalities, { query: { featured: 'true', city: testCitySlug } });
    const names = locRes.body.data.map((l) => l.name);
    assert(locRes.statusCode === 200 && names.includes(testLocalityEdited) && names.includes(testLocalityB), 'featured test localities missing');
    assert(!names.includes(testLocalityInactive), 'inactive locality must not appear on homepage');
    const orders = locRes.body.data.map((l) => l.displayOrder);
    assert(orders.every((v, i) => i === 0 || orders[i - 1] <= v), 'featured localities not sorted by displayOrder');

    const cityRes = await callController(getPublicCityOverview, { params: { slug: 'hyderabad' } });
    assert(cityRes.statusCode === 200, `city overview failed: ${cityRes.nextError?.message || cityRes.statusCode}`);
    const ov = cityRes.body.data;
    assert(typeof ov.city.localityCount === 'number' && ov.city.localityCount > 0, 'city overview localityCount missing');
    assert(!('microMarketCount' in ov.city), 'city overview must not expose market count');
    assert(Array.isArray(ov.projectsByLocation) && ov.projectsByLocation.length > 0, 'city overview localities missing');
    assert(ov.featuredProjects.length > 0, 'featured projects missing');
    assert(ov.topSearches.every((s) => !s.filters.microMarket), 'top searches must not include market filters');
  });

  await test('14. Excel import (city + locality only) creates a valid project', async () => {
    const XLSX = (await import('xlsx')).default;
    const row = {
      project_title: '__Test Excel Imported Project',
      developer: seededDeveloper.name,
      locations: testCityName,
      locality: testLocalityB,
      keywords: testProjectSlugs[3],
      startingPrice: '₹1.50 Cr*',
      categories: 'Luxury',
      propertyType: 'Apartments',
    };
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet([row]);
    XLSX.utils.book_append_sheet(wb, ws, 'Projects');
    const filePath = path.join(os.tmpdir(), `zvisory-import-${suffix}.xlsx`);
    XLSX.writeFile(wb, filePath);

    try {
      const res = await callController(adminBulkImportProjects, { file: { path: filePath } });
      assert(res.statusCode === 200, `import failed: ${res.statusCode} ${res.nextError?.message || ''}`);
      assert(res.body.summary.created === 1 && res.body.summary.failed === 0, `import summary mismatch: ${JSON.stringify(res.body.summary)}`);
      const imported = await Project.findOne({ slug: testProjectSlugs[3] }).lean();
      assert(imported, 'imported project not found');
      cleanupIds.projectIds.push(imported._id);
      assert(String(imported.cityId) === String(cityDoc._id), 'imported cityId mismatch');
      assert(String(imported.localityId) === String(lB._id), 'imported localityId mismatch');
      assert(imported.location === `${testLocalityB}, ${testCityName}`, `imported location mismatch: ${imported.location}`);
    } finally {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }

    const missingLoc = {
      project_title: '__Test Excel No Locality',
      developer: seededDeveloper.name,
      locations: testCityName,
      locality: '__NoSuchLocality__',
      keywords: `test-excel-bad-${suffix}`,
    };
    const wb2 = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb2, XLSX.utils.json_to_sheet([missingLoc]), 'Projects');
    const badPath = path.join(os.tmpdir(), `zvisory-import-bad-${suffix}.xlsx`);
    XLSX.writeFile(wb2, badPath);
    try {
      const badRes = await callController(adminBulkImportProjects, { file: { path: badPath } });
      assert(badRes.statusCode === 200 && badRes.body.summary.failed === 1 && badRes.body.summary.created === 0, 'import with unknown locality must fail row');
    } finally {
      if (fs.existsSync(badPath)) fs.unlinkSync(badPath);
    }
  });

  await test('15. Excel export produces an xlsx with all projects and city/locality columns', async () => {
    const XLSX = (await import('xlsx')).default;
    const res = await callController(adminExportProjects);
    assert(res.statusCode === 200 && res.buffer, `export failed: ${res.statusCode} ${res.nextError?.message || ''}`);
    const wb = XLSX.read(res.buffer, { type: 'buffer' });
    assert(wb.SheetNames.length === 1 && wb.SheetNames[0] === 'Projects', 'export missing Projects sheet');
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
    assert(rows.length === importedRowCount, `export rows expected ${importedRowCount}, got ${rows.length}`);
    const headers = Object.keys(rows[0] || {});
    assert(headers.includes('locations') && headers.includes('locality'), 'export headers missing locations/locality');
    assert(!headers.some((h) => /micro[_-]?market/i.test(h)), 'export must not contain market columns');
    assert(rows.some((r) => r.keywords === testProjectSlugs[3]), 'export missing imported test project');
    const hyderabadRow = rows.find((r) => r.locations === 'Hyderabad');
    assert(hyderabadRow && hyderabadRow.locality, 'exported city row missing locality value');
  });

  await test('16. Excel template/import definitions have no market columns', async () => {
    assert(REQUIRED_COLUMNS.includes('locations') && REQUIRED_COLUMNS.includes('locality'), 'required columns must be locations + locality');
    assert(!Object.keys(IMPORT_COLUMNS).some((k) => /micro[_-]?market/i.test(k)), 'import columns must not include market column');
  });

  await test('17. No MicroMarket code/model/route references remain', async () => {
    assert(Project.schema.path('microMarket') === undefined && Project.schema.path('microMarketId') === undefined, 'Project schema still defines markets');
    assert(Locality.schema.path('microMarket') === undefined, 'Locality schema still defines markets');
    assert(City.schema.path('localities') === undefined, 'City schema must not define localities array');
    assert(!fs.existsSync(path.join(SERVER_ROOT, 'models/microMarket.model.js')), 'microMarket model file still exists');
    assert(!fs.existsSync(path.join(REPO_ROOT, 'zvisory-web/src/app/api/admin/micro-markets')), 'frontend proxy routes still exist');

    const files = [
      ...walkFiles(path.join(SERVER_ROOT, 'controllers'), ['.js']),
      ...walkFiles(path.join(SERVER_ROOT, 'models'), ['.js']),
      ...walkFiles(path.join(SERVER_ROOT, 'routes'), ['.js']),
      ...walkFiles(path.join(SERVER_ROOT, 'services'), ['.js']),
      ...walkFiles(path.join(SERVER_ROOT, 'validations'), ['.js']),
      ...walkFiles(path.join(SERVER_ROOT, 'config'), ['.js']),
      ...walkFiles(path.join(SERVER_ROOT, 'utils'), ['.js']),
      path.join(SERVER_ROOT, 'app.js'),
      ...walkFiles(path.join(REPO_ROOT, 'zvisory-web/src'), ['.ts', '.tsx']),
    ];
    const offenders = files.filter((file) => /micro[_-]?market/i.test(fs.readFileSync(file, 'utf8')));
    assert(offenders.length === 0, `market references remain in: ${offenders.map((f) => path.relative(REPO_ROOT, f)).join(', ')}`);

    const residual = await Project.find({
      $or: [{ microMarket: { $exists: true } }, { microMarketId: { $exists: true } }],
    }).lean();
    assert(residual.length === 0, `projects still contain market fields: ${residual.length}`);
  });

  await test('18. Admin reference-data and delete guard work without markets', async () => {
    const refRes = await callController(adminGetReferenceData);
    assert(refRes.statusCode === 200, 'reference-data failed');
    const testNode = refRes.body.data.hierarchy.find((c) => String(c._id) === String(cityDoc._id));
    assert(testNode, 'test city missing from hierarchy tree');
    assert(testNode.localities.length === 2, `active localities in tree expected 2, got ${testNode.localities.length}`);
    assert(testNode.localities.every((l) => !('microMarkets' in l)), 'hierarchy still has markets');
    assert(refRes.body.data.localities.some((l) => l.slug === `test-loc-b-${suffix}`), 'flat localities missing test record');

    const delLoc = await callController(adminDeleteLocality, { params: { id: String(lA._id) } });
    assert(delLoc.nextError?.statusCode === 400, 'in-use locality delete must be rejected');
  });

  await test('19. Seeded dataset: 81 projects, 81 details, valid hierarchy and no duplicates', async () => {
    const allProjects = await Project.find({}).lean();
    const seeded = allProjects.filter(
      (p) =>
        !testProjectSlugs.includes(p.slug) &&
        !/^test-hier-/.test(p.slug) &&
        !/^test-excel-/.test(p.slug) &&
        !cleanupIds.cityIds.some((id) => String(id) === String(p.cityId))
    );
    assert(seeded.length === 81, `expected 81 seeded projects, got ${seeded.length}`);

    const detailsCount = await ProjectDetail.countDocuments({ projectId: { $in: seeded.map((p) => p._id) } });
    assert(detailsCount === 81, `expected 81 project details, got ${detailsCount}`);

    const [totalCities, totalLocalities, totalDevelopers] = await Promise.all([
      City.countDocuments(),
      Locality.countDocuments(),
      Developer.countDocuments(),
    ]);
    assert(totalCities >= 4, `expected >= 4 cities, got ${totalCities}`);
    assert(totalLocalities >= 49, `expected >= 49 localities, got ${totalLocalities}`);
    assert(totalDevelopers >= 30, `expected >= 30 developers, got ${totalDevelopers}`);

    const localityIds = new Set((await Locality.find({}).select('_id').lean()).map((l) => String(l._id)));
    for (const p of seeded) {
      assert(p.cityId && p.localityId, `seed project ${p.slug} missing cityId/localityId`);
      assert(localityIds.has(String(p.localityId)), `seed project ${p.slug} references missing locality`);
    }
    const locDocs = await Locality.find({}).lean();
    const locById = new Map(locDocs.map((l) => [String(l._id), l]));
    for (const p of seeded) {
      const loc = locById.get(String(p.localityId));
      assert(loc && String(loc.cityId) === String(p.cityId), `seed project ${p.slug} locality does not belong to its city`);
    }

    const dupLoc = await Locality.aggregate([
      { $group: { _id: { cityId: '$cityId', slug: '$slug' }, count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } },
    ]);
    assert(dupLoc.length === 0, 'duplicate locality slug found');
  });
} finally {
  await cleanup();
  await mongoose.disconnect();
}

console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  for (const r of results.filter((x) => !x.pass)) {
    console.log(` - ${r.name}: ${r.note}`);
  }
}
process.exit(failed > 0 ? 1 : 0);

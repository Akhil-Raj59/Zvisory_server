/**
 * Rebuilds zvisory-web/src/data/excel_projects_raw.json from the canonical
 * 81-row Projects.xlsx source with simplified City -> Locality mapping.
 *
 * Locality is taken from the explicit project location value in the banner info
 * (for example "Sector 59", "Kokapet", "Whitefield"). No fallback guessing is
 * used. Obsolete extra-location columns are removed.
 *
 * Run: node scripts/updateSampleExcel.js
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import XLSX from 'xlsx';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '../..');
const sourcePath = path.join(root, 'Projects.xlsx');
const outputPath = path.join(root, 'zvisory-web/src/data/excel_projects_raw.json');

const CITY_ALIASES = {
  gurgaon: 'Gurugram',
  gurugram: 'Gurugram',
  bangalore: 'Bengaluru',
  bengaluru: 'Bengaluru',
  hyderabad: 'Hyderabad',
  chennai: 'Chennai',
  madras: 'Chennai',
};

const clean = (val) => {
  if (val === null || val === undefined) return '';
  const text = String(val).trim();
  const upper = text.toUpperCase();
  if (!text || ['NULL', 'NONE', 'NO DATA', 'NA', 'N/A', 'URL'].includes(upper)) return '';
  return text;
};

const wb = XLSX.readFile(sourcePath);
const sheet = wb.Sheets[wb.SheetNames[0]];
const rows = XLSX.utils.sheet_to_json(sheet, { defval: '', raw: false });

const output = [];
const unresolved = [];

for (const raw of rows) {
  const rawCity = clean(raw.locations).split(';')[0].trim();
  const city = CITY_ALIASES[rawCity.toLowerCase()] || '';
  const banner = clean(raw.banner_info_section_value);
  const bannerParts = banner.split(';').map((s) => s.trim());
  const locationHint = clean(raw.__EMPTY_3 || raw.unnamed_col_12 || bannerParts[3] || bannerParts.slice(3).join(';'));
  if (!city || !locationHint || !clean(raw.project_title)) {
    unresolved.push({ title: clean(raw.project_title), city: rawCity, locationHint });
    continue;
  }

  const row = {
    ...raw,
    locations: city,
    locality: locationHint,
    unnamed_col_9: raw.__EMPTY || raw.unnamed_col_9 || '',
    unnamed_col_10: raw.__EMPTY_1 || raw.unnamed_col_10 || '',
    unnamed_col_11: raw.__EMPTY_2 || raw.unnamed_col_11 || '',
    unnamed_col_12: locationHint,
  };
  delete row.__EMPTY;
  delete row.__EMPTY_1;
  delete row.__EMPTY_2;
  delete row.__EMPTY_3;
  if (!clean(row.startingPrice)) row.startingPrice = clean(row.unnamed_col_10);
  output.push(row);
}

fs.writeFileSync(outputPath, `${JSON.stringify(output, null, 2)}\n`, 'utf-8');
console.log(`Wrote ${output.length} rows from ${rows.length} source rows. Unresolved: ${unresolved.length}`);
if (unresolved.length > 0) console.log(JSON.stringify(unresolved, null, 2));

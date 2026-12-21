/**
 * Generates the Zvisory client-ready Excel import template from the same
 * IMPORT_COLUMNS definition used by the parser (single source of truth).
 * Run: node scripts/generate_excel_template.js
 * Output: server/docs/Zvisory_Project_Import_Template.xlsx
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { generateExcelTemplate } from '../utils/excelImport.utils.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const outputDir = path.resolve(__dirname, '../docs');
fs.mkdirSync(outputDir, { recursive: true });
const outputPath = path.join(outputDir, 'Zvisory_Project_Import_Template.xlsx');

const buffer = await generateExcelTemplate();
fs.writeFileSync(outputPath, buffer);
console.log('Excel template generated:', outputPath);

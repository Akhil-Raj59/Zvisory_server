/**
 * Seed 5 sample banks without logos so the gold fallback tiles are visible.
 * Safe to re-run: existing banks with the same name are left untouched.
 *
 * Usage: node scripts/seedBanks.js
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import connectDB from '../config/dbConnection.js';
import Bank from '../models/bank.model.js';

const SAMPLE_BANKS = [
  'HDFC Bank',
  'ICICI Bank',
  'State Bank of India',
  'Axis Bank',
  'Kotak Mahindra Bank',
];

async function seedBanks() {
  await connectDB();
  console.log('MongoDB connected');

  let created = 0;
  for (let i = 0; i < SAMPLE_BANKS.length; i += 1) {
    const name = SAMPLE_BANKS[i];
    const result = await Bank.updateOne(
      { name },
      {
        $setOnInsert: {
          name,
          logoUrl: null,
          order: i,
          isActive: true,
        },
      },
      { upsert: true }
    );
    if (result.upsertedCount > 0) created += 1;
  }

  const total = await Bank.countDocuments();
  console.log(`Seed complete. Created ${created} bank(s). Total banks: ${total}.`);

  await mongoose.disconnect();
}

seedBanks().catch(async (err) => {
  console.error('Bank seed failed:', err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});

import mongoose, { Schema } from 'mongoose';

// One configuration per city. The config only stores admin choices (what to
// show and in what order). Counts, prices and developer stats are always
// calculated from Project records.
const cityPageConfigSchema = new Schema(
  {
    city: {
      type: Schema.Types.ObjectId,
      ref: 'City',
      required: [true, 'City reference is required'],
      unique: true,
      index: true,
    },
    locations: [
      {
        locality: { type: Schema.Types.ObjectId, ref: 'Locality', required: true },
        enabled: { type: Boolean, default: true },
        order: { type: Number, default: 0 },
      },
    ],
    statuses: [
      {
        key: { type: String, required: true, trim: true },
        enabled: { type: Boolean, default: true },
        order: { type: Number, default: 0 },
      },
    ],
    propertyTypes: [
      {
        key: { type: String, required: true, trim: true },
        enabled: { type: Boolean, default: true },
        order: { type: Number, default: 0 },
      },
    ],
    priceRanges: [
      {
        label: { type: String, required: true, trim: true },
        min: { type: Number, required: true, default: 0 },
        max: { type: Number, default: null },
        enabled: { type: Boolean, default: true },
        order: { type: Number, default: 0 },
      },
    ],
    featuredDevelopers: [
      {
        developer: { type: Schema.Types.ObjectId, ref: 'Developer', required: true },
        enabled: { type: Boolean, default: true },
        order: { type: Number, default: 0 },
      },
    ],
    topSearches: [
      {
        label: { type: String, required: true, trim: true },
        filters: { type: Schema.Types.Mixed, default: {} },
        enabled: { type: Boolean, default: true },
        order: { type: Number, default: 0 },
      },
    ],
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

const CityPageConfig =
  mongoose.models.CityPageConfig || mongoose.model('CityPageConfig', cityPageConfigSchema);

export default CityPageConfig;

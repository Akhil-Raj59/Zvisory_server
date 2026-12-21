import mongoose, { Schema } from 'mongoose';

const localitySchema = new Schema(
  {
    name: {
      type: String,
      required: [true, 'Locality name is required'],
      trim: true,
      index: true,
    },
    slug: {
      type: String,
      required: [true, 'Locality slug is required'],
      trim: true,
      lowercase: true,
      match: [/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be valid kebab-case (e.g. gachibowli)'],
    },
    cityId: {
      type: Schema.Types.ObjectId,
      ref: 'City',
      required: [true, 'City reference is required'],
      index: true,
    },
    isFeatured: {
      type: Boolean,
      default: false,
      index: true,
    },
    displayOrder: {
      type: Number,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    image: {
      type: String,
      trim: true,
      default: '',
    },
    shortDescription: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { timestamps: true }
);

// Slug and name are unique inside one city only.
localitySchema.index({ cityId: 1, slug: 1 }, { unique: true });
localitySchema.index({ cityId: 1, name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });
localitySchema.index({ isActive: 1, isFeatured: 1, displayOrder: 1 });
localitySchema.index({ cityId: 1, isActive: 1, displayOrder: 1 });

const Locality = mongoose.models.Locality || mongoose.model('Locality', localitySchema);
export default Locality;

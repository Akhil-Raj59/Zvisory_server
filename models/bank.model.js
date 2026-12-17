import mongoose, { Schema } from 'mongoose';

const bankSchema = new Schema(
  {
    name: {
      type: String,
      required: [true, 'Bank name is required'],
      trim: true,
      maxlength: [120, 'Bank name cannot exceed 120 characters'],
      index: true,
    },
    logoUrl: {
      type: String,
      trim: true,
      default: null,
    },
    order: {
      type: Number,
      default: 0,
      index: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

bankSchema.index({ isActive: 1, order: 1 });

const Bank = mongoose.models.Bank || mongoose.model('Bank', bankSchema);
export default Bank;

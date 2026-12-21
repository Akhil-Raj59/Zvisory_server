import { z } from 'zod';

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const createLocalitySchema = z.object({
  name: z.string().min(2, 'Locality name must be at least 2 characters').max(120),
  slug: z.string().regex(slugRegex, 'Slug must be valid kebab-case').optional().or(z.literal('')),
  cityId: z.string().min(1, 'City is required'),
  isFeatured: z.boolean().optional().default(false),
  displayOrder: z.coerce.number().int().optional().default(0),
  isActive: z.boolean().optional().default(true),
  image: z.string().optional().default(''),
  shortDescription: z.string().max(300).optional().default(''),
});

export const updateLocalitySchema = createLocalitySchema.partial();

import { z } from 'zod';

const numberish = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() !== '' ? Number(value) : value),
  z.number().finite()
);

const nullableNumberish = z.preprocess(
  (value) =>
    value === '' || value === undefined || value === null
      ? null
      : typeof value === 'string'
        ? Number(value)
        : value,
  z.number().finite().nullable()
);

const filterValue = z.union([z.string(), z.number(), z.null()]);

export const cityPageConfigSchema = z.object({
  locations: z.array(
    z.object({
      locality: z.string().min(1, 'Locality id is required'),
      enabled: z.boolean().optional().default(true),
    })
  ),
  statuses: z.array(
    z.object({
      key: z.string().min(1, 'Status key is required'),
      enabled: z.boolean().optional().default(true),
    })
  ),
  propertyTypes: z.array(
    z.object({
      key: z.string().min(1, 'Property type key is required'),
      enabled: z.boolean().optional().default(true),
    })
  ),
  priceRanges: z.array(
    z.object({
      label: z.string().min(1, 'Price range label is required'),
      min: numberish,
      max: nullableNumberish,
      enabled: z.boolean().optional().default(true),
    })
  ),
  featuredDevelopers: z.array(
    z.object({
      developer: z.string().min(1, 'Developer id is required'),
      enabled: z.boolean().optional().default(true),
    })
  ),
  topSearches: z.array(
    z.object({
      label: z.string().min(1, 'Search title is required'),
      filters: z.record(z.string(), filterValue).optional().default({}),
      enabled: z.boolean().optional().default(true),
    })
  ),
});

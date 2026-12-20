// ============================================================
// Zod Validation Schemas — Books & Categories
// ============================================================

import { z } from 'zod';

const isbnSchema = z
  .string()
  .trim()
  .min(1, 'ISBN is required')
  .max(20, 'ISBN must be 20 characters or fewer');

const accessionNumberSchema = z
  .string()
  .trim()
  .min(1, 'Accession number is required')
  .max(100, 'Accession number must be 100 characters or fewer');

const categoryIdSchema = z.string().trim().min(1, 'Sub category is required');
const mainCategorySchema = z.enum([
  '000',
  '100',
  '200',
  '300',
  '400',
  '500',
  '600',
  '700',
  '800',
  '900',
  'FIL',
]);

const classificationNumberSchema = z
  .string()
  .trim()
  .regex(/^\d{1,3}(?:\.\d{1,5})?$/, 'Classification number must contain up to 3 digits and up to 5 decimal places')
  .refine((value) => Number(value) >= 0 && Number(value) <= 999, 'Classification number must be between 000 and 999');

const imageUrlSchema = z.string().trim().refine((value) => {
  try {
    const protocol = new URL(value).protocol;
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}, 'Cover image must be an HTTP or HTTPS URL');

export const currentBorrowersParamsSchema = z.object({
  params: z.object({
    id: z.string()
      .trim()
      .min(1, 'Book ID is required')
      .max(100, 'Book ID is invalid')
      .regex(/^[A-Za-z0-9_-]+$/, 'Book ID is invalid'),
  }),
});

export const borrowedBooksQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).max(1_000_000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(120).default(''),
    status: z.enum(['all', 'borrowed', 'dueSoon', 'dueToday', 'overdue']).default('all'),
    sort: z.enum(['dueEarliest', 'dueLatest', 'borrowerAz', 'bookTitleAz']).default('dueEarliest'),
  }).strict(),
});

export const createBookSchema = z.object({
  body: z.object({
    isbn: isbnSchema,
    accessionNo: accessionNumberSchema,
    title: z.string().min(1, 'Title is required').max(255),
    author: z.string().min(1, 'Author is required').max(255),
    publisher: z.string().optional(),
    publishYear: z.coerce.number().int().min(1000).max(9999).optional(),
    edition: z.string().optional(),
    pages: z.coerce.number().int().positive().optional(),
    categoryId: categoryIdSchema,
    mainCategory: mainCategorySchema,
    classificationNumber: classificationNumberSchema,
    replacementValue: z.coerce.number({ invalid_type_error: 'Replacement value must be a valid number' }).min(0, 'Replacement value must be zero or greater').max(1000000000, 'Replacement value is too large').refine((value) => Number.isFinite(value), 'Replacement value must be a valid number'),
    description: z.string().optional(),
    coverImage: imageUrlSchema.optional(),
    language: z.string().default('English'),
    shelf: z.string().optional(),
    row: z.string().optional(),
    copies: z.coerce.number().int().positive().default(1),
    availableCopies: z.coerce.number().int().nonnegative().optional(),
  }),
});

export const updateBookSchema = z.object({
  body: z.object({
    isbn: z.string().optional(),
    title: z.string().max(255).optional(),
    author: z.string().max(255).optional(),
    publisher: z.string().optional(),
    publishYear: z.coerce.number().int().min(1000).max(9999).optional(),
    edition: z.string().optional(),
    pages: z.coerce.number().int().positive().optional(),
    categoryId: z.string().optional(),
    mainCategory: mainCategorySchema.optional(),
    classificationNumber: classificationNumberSchema.optional(),
    replacementValue: z.coerce.number({ invalid_type_error: 'Replacement value must be a valid number' }).min(0, 'Replacement value must be zero or greater').max(1000000000, 'Replacement value is too large').refine((value) => Number.isFinite(value), 'Replacement value must be a valid number').optional(),
    description: z.string().optional(),
    coverImage: imageUrlSchema.optional(),
    language: z.string().optional(),
    shelf: z.string().optional(),
    row: z.string().optional(),
    copies: z.coerce.number().int().positive().optional(),
    availableCopies: z.coerce.number().int().nonnegative().optional(),
    status: z.enum(['AVAILABLE', 'BORROWED', 'RESERVED', 'MAINTENANCE', 'LOST']).optional(),
  }),
});

export const createCategorySchema = z.object({
  body: z.object({
    name: z.string().min(1, 'Name is required').max(100),
    slug: z
      .string()
      .min(1)
      .max(100)
      .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase alphanumeric with dashes')
      .optional(),
    description: z.string().optional(),
    parentId: z.string().optional(),
  }),
});

// ─── E-Book Schemas ──────────────────────────────────────

export const createEBookSchema = z.object({
  body: z.object({
    isbn: isbnSchema,
    title: z.string().min(1, 'Title is required').max(255),
    author: z.string().min(1, 'Author is required').max(255),
    publisher: z.string().optional(),
    publishYear: z.coerce.number().int().min(1000).max(9999).optional(),
    edition: z.string().optional(),
    categoryId: categoryIdSchema,
    mainCategory: mainCategorySchema,
    classificationNumber: classificationNumberSchema,
    description: z.string().optional(),
    coverImage: z.string().url().optional(),
    language: z.string().default('English'),
    fileUrl: z.string().url('File URL must be a valid URL'),
    fileSize: z.coerce.number().int().positive().optional(),
    format: z.enum(['PDF', 'EPUB', 'MOBI']).optional(),
  }),
});

export const uploadEBookSchema = createEBookSchema.omit({ body: true }).extend({
  body: createEBookSchema.shape.body
    .omit({ fileUrl: true })
    .extend({ fileUrl: z.string().url('File URL must be a valid URL').optional() }),
});

export const updateEBookSchema = z.object({
  body: z.object({
    isbn: z.string().optional(),
    title: z.string().max(255).optional(),
    author: z.string().max(255).optional(),
    publisher: z.string().optional(),
    publishYear: z.coerce.number().int().min(1000).max(9999).optional(),
    edition: z.string().optional(),
    categoryId: z.string().optional(),
    mainCategory: mainCategorySchema.optional(),
    classificationNumber: classificationNumberSchema.optional(),
    description: z.string().optional(),
    coverImage: z.string().url().optional(),
    language: z.string().optional(),
    fileUrl: z.string().url().optional(),
    fileSize: z.coerce.number().int().positive().optional(),
    format: z.enum(['PDF', 'EPUB', 'MOBI']).optional(),
    status: z.enum(['AVAILABLE', 'BORROWED', 'RESERVED', 'MAINTENANCE', 'LOST']).optional(),
  }),
});

// ─── Category Update Schema ──────────────────────────────

export const updateCategorySchema = z.object({
  body: z.object({
    name: z.string().min(1).max(100).optional(),
    slug: z
      .string()
      .min(1)
      .max(100)
      .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase alphanumeric with dashes')
      .optional(),
    description: z.string().optional(),
    parentId: z.string().nullable().optional(),
  }),
});

export type CreateBookInput = z.infer<typeof createBookSchema>['body'];
export type UpdateBookInput = z.infer<typeof updateBookSchema>['body'];
export type CreateCategoryInput = z.infer<typeof createCategorySchema>['body'];
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>['body'];
export type CreateEBookInput = z.infer<typeof createEBookSchema>['body'];
export type UpdateEBookInput = z.infer<typeof updateEBookSchema>['body'];

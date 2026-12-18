// ============================================================
// Book & Category Service
// ============================================================

import { Prisma, BookStatus } from '@prisma/client';
import { prisma } from '../config';
import { NotFoundError, ConflictError, BadRequestError } from '../utils/errors';
import { getPaginationParams, buildPaginationMeta } from '../utils/pagination';
import { CreateBookInput, UpdateBookInput, CreateCategoryInput } from '../validators';
import { DEWEY_SECOND_SUMMARY, normalizeClassificationNumber } from '../constants/categories';
import { getSortParams } from '../utils/sorting';
import { recordActivity } from './activity-log.service';

export class BookService {
  // ============================================================
  // Physical Books
  // ============================================================

  /**
   * List all books with pagination, search, and filtering
   */
  async listBooks(query: Record<string, unknown>) {
    const { page, limit, skip, take } = getPaginationParams(query);
    const { sort, order } = getSortParams(query, ['title', 'author', 'classification', 'createdAt', 'availability'] as const, 'title', 'asc');

    const where: Prisma.BookWhereInput = { deletedAt: null };

    // Catalog search matches book titles from the beginning.
    if (query.search) {
      const search = query.search as string;
      where.title = { startsWith: search, mode: 'insensitive' };
    }

    // Filter by status
    if (query.status) {
      where.status = query.status as BookStatus;
    }

    // Filter by category. Expand a selected parent to its descendants before
    // querying books so the indexed categoryId column does the actual filtering.
    if (query.categoryId) {
      const categoryIds = await this.getCategoryAndDescendantIds(String(query.categoryId));
      where.categoryId = { in: categoryIds };
    }
    if (query.categoryMain) {
      where.mainCategory = String(query.categoryMain);
    }

    if (query.classificationNumber) {
      where.classificationNumber = { contains: query.classificationNumber as string };
    }

    const [books, total] = await Promise.all([
      prisma.book.findMany({
        where,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          _count: { select: { borrowTransactions: true } },
        },
        orderBy: sort === 'availability'
          ? [{ availableCopies: order === 'asc' ? 'desc' : 'asc' }, { title: 'asc' }, { id: 'asc' }]
          : [{ [sort === 'classification' ? 'classificationNumber' : sort]: order }, { id: 'asc' }],
        skip,
        take,
      }),
      prisma.book.count({ where }),
    ]);
    return {
      books,
      meta: buildPaginationMeta(total, { page, limit, skip, take }),
    };
  }

  private async getCategoryAndDescendantIds(categoryId: string): Promise<string[]> {
    const ids = [categoryId];
    let parentIds = [categoryId];

    while (parentIds.length > 0) {
      const children = await prisma.category.findMany({
        where: { parentId: { in: parentIds } },
        select: { id: true },
      });
      const childIds = children.map((child) => child.id).filter((id) => !ids.includes(id));
      ids.push(...childIds);
      parentIds = childIds;
    }

    return ids;
  }

  /**
   * Get book by ID
   */
  async getBookById(id: string) {
    const book = await prisma.book.findUnique({
      where: { id },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        borrowTransactions: {
          where: { status: 'ACTIVE' },
          include: {
            user: { select: { id: true, firstName: true, lastName: true, libraryId: true } },
          },
        },
        reservations: {
          where: { status: { in: ['ACTIVE', 'APPROVED'] } },
          include: {
            user: { select: { id: true, firstName: true, lastName: true, libraryId: true } },
          },
          orderBy: { queuePosition: 'asc' },
        },
      },
    });

    if (!book) throw new NotFoundError('Book');
    return book;
  }

  async getBookAddedBy(id: string) {
    const book = await prisma.book.findUnique({
      where: { id },
      select: { addedByName: true },
    });

    if (!book) throw new NotFoundError('Book');
    return { addedByName: book.addedByName };
  }

  async getCurrentBorrowers(bookId: string) {
    const borrowers = await prisma.$queryRaw<Array<{
      id: string;
      memberId: string | null;
      dueDate: Date | null;
      status: 'ACTIVE' | 'OVERDUE';
      totalCount: number;
      userId: string | null;
      firstName: string | null;
      lastName: string | null;
      suffix: string | null;
      avatar: string | null;
    }>>`
      SELECT
        bt.id,
        bt.user_id AS "memberId",
        bt.due_date AS "dueDate",
        bt.status::text AS status,
        COUNT(*) OVER()::int AS "totalCount",
        u.id AS "userId",
        u.first_name AS "firstName",
        u.last_name AS "lastName",
        u.suffix,
        u.avatar
      FROM borrow_transactions bt
      LEFT JOIN users u ON u.id = bt.user_id
      WHERE bt.book_id = ${bookId}
        AND bt.status IN ('ACTIVE', 'OVERDUE')
        AND bt.return_date IS NULL
      ORDER BY bt.due_date ASC NULLS LAST, bt.id ASC
      LIMIT 10
    `;

    return {
      totalCount: borrowers[0]?.totalCount ?? 0,
      borrowers: borrowers.map((borrower) => ({
        id: borrower.id,
        memberId: borrower.memberId,
        dueDate: borrower.dueDate,
        status: borrower.status,
        user: borrower.userId ? {
          id: borrower.userId,
          firstName: borrower.firstName ?? '',
          lastName: borrower.lastName ?? '',
          suffix: borrower.suffix,
          avatar: borrower.avatar,
        } : null,
      })),
    };
  }

  /**
   * Create a new book
   */
  async createBook(
    data: CreateBookInput,
    actor: { userId: string; ipAddress?: string; userAgent?: string },
  ) {
    const existing = await prisma.book.findUnique({
      where: { accessionNo: data.accessionNo },
    });
    if (existing) throw new ConflictError('Book with this accession number already exists');

    const copies = Number(data.copies) || 1;
    const availableCopies = data.availableCopies == null
      ? copies
      : Number(data.availableCopies);
    if (!Number.isInteger(availableCopies) || availableCopies < 0 || availableCopies > copies) {
      throw new BadRequestError('Available copies must be between 0 and total copies');
    }

    const book = await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: actor.userId },
        select: { firstName: true, lastName: true },
      });
      const performedByName = user
        ? `${user.firstName} ${user.lastName}`.trim()
        : undefined;
      const createdBook = await tx.book.create({
        data: {
          isbn: data.isbn,
          accessionNo: data.accessionNo,
          title: data.title,
          author: data.author,
          publisher: data.publisher || null,
          publishYear: data.publishYear ? Number(data.publishYear) : null,
          edition: data.edition || null,
          pages: data.pages ? Number(data.pages) : null,
          categoryId: data.categoryId,
          mainCategory: data.mainCategory || null,
          classificationNumber: normalizeClassificationNumber(data.classificationNumber),
          replacementValue: new Prisma.Decimal(Number(data.replacementValue ?? 0)),
          description: data.description || null,
          coverImage: data.coverImage || null,
          language: data.language || 'English',
          shelf: data.shelf || null,
          row: data.row || null,
          copies,
          availableCopies,
          addedByName: performedByName || null,
        },
        include: {
          category: { select: { id: true, name: true, slug: true } },
        },
      });

      await recordActivity({
        userId: actor.userId,
        action: 'ADD_BOOK',
        description: `Added book "${createdBook.title}"`,
        entity: 'Book',
        entityId: createdBook.id,
        ipAddress: actor.ipAddress,
        details: {
          bookId: createdBook.id,
          bookTitle: createdBook.title,
          ...(performedByName ? { performedByName } : {}),
          ...(actor.userAgent ? { userAgent: actor.userAgent } : {}),
        },
      }, tx);

      return createdBook;
    });

    return book;
  }

  /**
   * Update a book
   */
  async updateBook(
    id: string,
    input: UpdateBookInput,
    actor: { userId: string; ipAddress?: string; userAgent?: string },
  ) {
    const updated = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM books WHERE id = ${id} FOR UPDATE
      `;
      const book = await tx.book.findUnique({ where: { id } });
      if (!book) throw new NotFoundError('Book');

      const copies = input.copies ?? book.copies;
      const effectiveStatus = input.status ?? book.status;
      const isUnavailable = effectiveStatus === 'MAINTENANCE' || effectiveStatus === 'LOST';
      const restoringAvailability = input.status === 'AVAILABLE'
        && (book.status === 'MAINTENANCE' || book.status === 'LOST');
      let availableCopies = input.availableCopies ?? book.availableCopies;

      if (isUnavailable) {
        availableCopies = 0;
      } else if (restoringAvailability) {
        const checkedOutCopies = await tx.borrowTransaction.count({
          where: { bookId: id, status: { in: ['ACTIVE', 'OVERDUE'] } },
        });
        availableCopies = Math.max(0, copies - checkedOutCopies);
      } else if (input.copies !== undefined) {
        availableCopies = Math.max(0, copies - (book.copies - book.availableCopies));
      }

      const updatedBook = await tx.book.update({
        where: { id },
        data: {
          ...input,
          ...(input.publishYear !== undefined && { publishYear: Number(input.publishYear) }),
          ...(input.pages !== undefined && { pages: Number(input.pages) }),
          ...(input.copies !== undefined && { copies: Number(input.copies) }),
          availableCopies,
          ...(input.replacementValue !== undefined && { replacementValue: new Prisma.Decimal(Number(input.replacementValue)) }),
          ...(input.classificationNumber !== undefined && {
            classificationNumber: normalizeClassificationNumber(input.classificationNumber),
          }),
        },
        include: {
          category: { select: { id: true, name: true, slug: true } },
        },
      });
      await recordActivity({
        userId: actor.userId,
        action: 'UPDATE_BOOK',
        description: `Edited book "${updatedBook.title}"`,
        entity: 'Book',
        entityId: updatedBook.id,
        ipAddress: actor.ipAddress,
        details: {
          bookTitle: updatedBook.title,
          accessionNo: updatedBook.accessionNo,
          ...(actor.userAgent ? { userAgent: actor.userAgent } : {}),
        },
      }, tx);
      return updatedBook;
    });

    return updated;
  }

  /**
   * Delete a book
   */
  async deleteBook(
    id: string,
    actor: { userId: string; ipAddress?: string; userAgent?: string },
  ) {
    const book = await prisma.book.findUnique({ where: { id } });
    if (!book) throw new NotFoundError('Book');

    // Check for active transactions
    const activeTx = await prisma.borrowTransaction.count({
      where: { bookId: id, status: 'ACTIVE' },
    });
    if (activeTx > 0) {
      throw new ConflictError('Cannot delete book with active borrow transactions');
    }

    const archivedAt = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.book.update({ where: { id }, data: { deletedAt: archivedAt, archivedAt } });
      await recordActivity({
        userId: actor.userId,
        action: 'DELETE_BOOK',
        description: `Deleted book "${book.title}"`,
        entity: 'Book',
        entityId: book.id,
        ipAddress: actor.ipAddress,
        details: {
          bookId: book.id,
          bookTitle: book.title,
          ...(actor.userAgent ? { userAgent: actor.userAgent } : {}),
        },
      }, tx);
    });
  }

  async listArchivedBooks() {
    return prisma.book.findMany({
      where: { deletedAt: { not: null } },
      include: { category: true },
      orderBy: [{ archivedAt: 'desc' }, { deletedAt: 'desc' }],
    });
  }

  async restoreBook(id: string) {
    const book = await prisma.book.findUnique({ where: { id } });
    if (!book) throw new NotFoundError('Book');
    return prisma.book.update({ where: { id }, data: { deletedAt: null, archivedAt: null } });
  }

  // ============================================================
  // Categories
  // ============================================================

  /**
   * List all categories (tree structure)
   */
  async listCategories() {
    // Keep the category API usable even when a deployment has not run the latest seed.
    const categories = await prisma.$transaction(
      DEWEY_SECOND_SUMMARY.map(([code, name]) => prisma.category.upsert({
        where: { slug: `dewey-${code}` },
        update: { name: `${code} ${name}`, description: `Dewey Decimal 2nd Summary ${code}`, parentId: null },
        create: {
          id: `dewey-${code}`,
          name: `${code} ${name}`,
          slug: `dewey-${code}`,
          description: `Dewey Decimal 2nd Summary ${code}`,
        },
      }))
    );

    const categoriesByCode = new Map(categories.map((category) => [category.slug.slice(-3), category]));
    const childrenByParent = new Map<string, string[]>();
    for (const category of categories) {
      const code = category.slug.slice(-3);
      if (code.endsWith('00')) continue;
      const parentCode = `${code[0]}00`;
      const parent = categoriesByCode.get(parentCode);
      if (!parent || category.parentId === parent.id) continue;
      const childIds = childrenByParent.get(parent.id) || [];
      childIds.push(category.id);
      childrenByParent.set(parent.id, childIds);
    }
    if (childrenByParent.size > 0) {
      await prisma.$transaction(
        Array.from(childrenByParent, ([parentId, ids]) => prisma.category.updateMany({
          where: { id: { in: ids } },
          data: { parentId },
        }))
      );
    }

    return prisma.category.findMany({
      where: { slug: { startsWith: 'dewey-' } },
      include: {
        children: { include: { _count: { select: { books: true, eBooks: true } } } },
        _count: { select: { books: true, eBooks: true } },
      },
      orderBy: { name: 'asc' },
    });
    return categories;
  }

  /**
   * Create a category
   */
  async createCategory(input: CreateCategoryInput) {
    const slug = input.slug || input.name.toLowerCase().replace(/\s+/g, '-');

    const existing = await prisma.category.findUnique({ where: { slug } });
    if (existing) throw new ConflictError('Category with this slug already exists');

    const category = await prisma.category.create({
      data: { ...input, slug },
      include: { parent: { select: { id: true, name: true } } },
    });

    return category;
  }

  /**
   * Get category by ID
   */
  async getCategoryById(id: string) {
    const category = await prisma.category.findUnique({
      where: { id },
      include: {
        parent: { select: { id: true, name: true, slug: true } },
        children: { select: { id: true, name: true, slug: true } },
        _count: { select: { books: true, eBooks: true } },
      },
    });

    if (!category) throw new NotFoundError('Category');
    return category;
  }

  /**
   * Update a category
   */
  async updateCategory(id: string, input: Partial<CreateCategoryInput>) {
    const category = await prisma.category.findUnique({ where: { id } });
    if (!category) throw new NotFoundError('Category');

    const data: any = { ...input };
    if (input.name && !input.slug) {
      data.slug = input.name.toLowerCase().replace(/\s+/g, '-');
    }

    const updated = await prisma.category.update({
      where: { id },
      data,
      include: {
        parent: { select: { id: true, name: true } },
        _count: { select: { books: true, eBooks: true } },
      },
    });

    return updated;
  }

  /**
   * Delete a category
   */
  async deleteCategory(id: string) {
    const category = await prisma.category.findUnique({ where: { id } });
    if (!category) throw new NotFoundError('Category');

    const bookCount = await prisma.book.count({ where: { categoryId: id } });
    if (bookCount > 0) {
      throw new ConflictError('Cannot delete category with associated books');
    }

    await prisma.category.delete({ where: { id } });
  }
}

export const bookService = new BookService();

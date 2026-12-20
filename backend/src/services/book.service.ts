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
import { currentBorrowedLoanFilter } from '../utils/current-borrowed-loans';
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
        AND ${currentBorrowedLoanFilter()}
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

  async listCurrentlyBorrowedBooks(query: {
    page: number;
    pageSize: number;
    search: string;
    status: 'all' | 'borrowed' | 'dueSoon' | 'dueToday' | 'overdue';
    sort: 'dueEarliest' | 'dueLatest' | 'borrowerAz' | 'bookTitleAz';
  }) {
    const pageOffset = (query.page - 1) * query.pageSize;
    const escapedSearch = query.search.replace(/[!%_]/g, (character) => `!${character}`);
    const searchPattern = `%${escapedSearch}%`;
    const searchFilter = query.search
      ? Prisma.sql`(
          COALESCE(b.book_title, '') ILIKE ${searchPattern} ESCAPE '!'
          OR COALESCE(b.accession_no, '') ILIKE ${searchPattern} ESCAPE '!'
          OR COALESCE(b.borrower_name, '') ILIKE ${searchPattern} ESCAPE '!'
        )`
      : Prisma.sql`TRUE`;
    const statusFilters = {
      all: Prisma.sql`TRUE`,
      borrowed: Prisma.sql`"dueStatus" = 'BORROWED'`,
      dueSoon: Prisma.sql`"dueStatus" = 'DUE_SOON'`,
      dueToday: Prisma.sql`"dueStatus" = 'DUE_TODAY'`,
      overdue: Prisma.sql`"dueStatus" = 'OVERDUE'`,
    };
    const orderBy = {
      dueEarliest: 'due_date ASC NULLS LAST, id ASC',
      dueLatest: 'due_date DESC NULLS LAST, id ASC',
      borrowerAz: 'borrower_name ASC NULLS LAST, book_title ASC NULLS LAST, id ASC',
      bookTitleAz: 'book_title ASC NULLS LAST, borrower_name ASC NULLS LAST, id ASC',
    }[query.sort];

    const rows = await prisma.$queryRaw<Array<{
      totalBorrowed: number;
      dueSoonCount: number;
      overdueCount: number;
      dueTodayCount: number;
      totalFiltered: number;
      id: string | null;
      bookId: string | null;
      bookTitle: string | null;
      bookAuthor: string | null;
      accessionNo: string | null;
      coverImage: string | null;
      bookDeleted: boolean;
      memberId: string | null;
      borrowerName: string | null;
      memberType: string | null;
      avatar: string | null;
      borrowedAt: Date | null;
      dueDate: Date | null;
      dueStatus: 'BORROWED' | 'DUE_SOON' | 'DUE_TODAY' | 'OVERDUE' | null;
      daysOverdue: number | null;
    }>>`
      WITH manila_clock AS (
        SELECT timezone('Asia/Manila', now())::date AS today
      ),
      active_loans AS (
        SELECT
          bt.id,
          bt.book_id AS book_id,
          bt.user_id AS member_id,
          bt.borrow_date AS borrowed_at,
          bt.due_date AS due_date,
          b.title AS book_title,
          b.author AS book_author,
          b.accession_no AS accession_no,
          b.cover_image AS cover_image,
          (b.deleted_at IS NOT NULL) AS book_deleted,
          u.first_name AS first_name,
          u.last_name AS last_name,
          u.suffix AS suffix,
          u.role::text AS member_type,
          u.avatar AS avatar,
          concat_ws(' ', u.first_name, u.last_name, NULLIF(u.suffix, '')) AS borrower_name,
          CASE
            WHEN bt.due_date IS NULL THEN 'BORROWED'
            WHEN ((bt.due_date AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Manila')::date < mc.today THEN 'OVERDUE'
            WHEN ((bt.due_date AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Manila')::date = mc.today THEN 'DUE_TODAY'
            WHEN ((bt.due_date AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Manila')::date <= mc.today + 2 THEN 'DUE_SOON'
            ELSE 'BORROWED'
          END AS due_status,
          CASE
            WHEN bt.due_date IS NULL
              OR ((bt.due_date AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Manila')::date >= mc.today
            THEN 0
            ELSE mc.today - ((bt.due_date AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Manila')::date
          END::int AS days_overdue
        FROM borrow_transactions bt
        LEFT JOIN books b ON b.id = bt.book_id
        LEFT JOIN users u ON u.id = bt.user_id
        CROSS JOIN manila_clock mc
        WHERE ${currentBorrowedLoanFilter()}
      ),
      searched_rows AS (
        SELECT
          b.*,
          b.due_status AS "dueStatus"
        FROM active_loans b
        WHERE ${searchFilter}
      ),
      stats AS (
        SELECT
          COUNT(*)::int AS total_borrowed,
          COUNT(*) FILTER (WHERE due_status = 'DUE_SOON')::int AS due_soon_count,
          COUNT(*) FILTER (WHERE due_status = 'OVERDUE')::int AS overdue_count,
          COUNT(*) FILTER (WHERE due_status = 'DUE_TODAY')::int AS due_today_count
        FROM searched_rows
      ),
      filtered_rows AS (
        SELECT *
        FROM searched_rows
        WHERE ${statusFilters[query.status]}
      ),
      filtered_count AS (
        SELECT COUNT(*)::int AS total_filtered FROM filtered_rows
      ),
      page_rows AS (
        SELECT *
        FROM filtered_rows
        ORDER BY ${Prisma.raw(orderBy)}
        LIMIT ${query.pageSize}
        OFFSET ${pageOffset}
      )
      SELECT
        stats.total_borrowed AS "totalBorrowed",
        stats.due_soon_count AS "dueSoonCount",
        stats.overdue_count AS "overdueCount",
        stats.due_today_count AS "dueTodayCount",
        filtered_count.total_filtered AS "totalFiltered",
        page_rows.id,
        page_rows.book_id AS "bookId",
        page_rows.book_title AS "bookTitle",
        page_rows.book_author AS "bookAuthor",
        page_rows.accession_no AS "accessionNo",
        page_rows.cover_image AS "coverImage",
        page_rows.book_deleted AS "bookDeleted",
        page_rows.member_id AS "memberId",
        page_rows.borrower_name AS "borrowerName",
        page_rows.member_type AS "memberType",
        page_rows.avatar,
        page_rows.borrowed_at AS "borrowedAt",
        page_rows.due_date AS "dueDate",
        page_rows.due_status AS "dueStatus",
        page_rows.days_overdue AS "daysOverdue"
      FROM stats
      CROSS JOIN filtered_count
      LEFT JOIN page_rows ON TRUE
    `;

    const first = rows[0];
    const loans = rows.flatMap((row) => row.id === null ? [] : [{
        id: row.id,
        bookId: row.bookId,
        book: row.bookId ? {
          title: row.bookTitle ?? 'Unknown book',
          author: row.bookAuthor,
          accessionNo: row.accessionNo,
          coverImage: row.coverImage,
        } : null,
        bookDeleted: row.bookDeleted,
        memberId: row.memberId,
        member: row.memberId ? {
          name: row.borrowerName?.trim() || 'Unknown member',
          type: row.memberType,
          avatar: row.avatar,
        } : null,
        borrowedAt: row.borrowedAt,
        dueDate: row.dueDate,
        status: row.dueStatus ?? 'BORROWED',
        daysOverdue: row.daysOverdue ?? 0,
      }]);

    return {
      loans,
      summary: {
        totalBorrowed: first?.totalBorrowed ?? 0,
        dueSoon: first?.dueSoonCount ?? 0,
        overdue: first?.overdueCount ?? 0,
        dueToday: first?.dueTodayCount ?? 0,
      },
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        totalCount: first?.totalFiltered ?? 0,
        totalPages: Math.ceil((first?.totalFiltered ?? 0) / query.pageSize),
      },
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

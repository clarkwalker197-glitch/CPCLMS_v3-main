import { Prisma } from '@prisma/client';

export const CURRENT_BORROWED_STATUSES = ['ACTIVE', 'OVERDUE'] as const;

export function currentBorrowedLoanFilter(alias: 'bt' = 'bt'): Prisma.Sql {
  const statuses = CURRENT_BORROWED_STATUSES.map(
    (status) => Prisma.sql`${status}::"TransactionStatus"`
  );
  return Prisma.sql`
    ${Prisma.raw(alias)}.status IN (${Prisma.join(statuses)})
    AND ${Prisma.raw(alias)}.return_date IS NULL
  `;
}

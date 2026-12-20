export type CurrentBorrower = {
  id: string;
  memberId: string | null;
  dueDate: string | null;
  status: "ACTIVE" | "OVERDUE";
  user: {
    id: string;
    firstName: string;
    lastName: string;
    suffix: string | null;
    avatar: string | null;
  } | null;
};

export type CurrentBorrowersResponse = {
  borrowers: CurrentBorrower[];
  totalCount: number;
};

export type BorrowedBooksLoan = {
  id: string;
  bookId: string | null;
  book: {
    title: string;
    author: string | null;
    accessionNo: string | null;
    coverImage: string | null;
  } | null;
  bookDeleted: boolean;
  memberId: string | null;
  member: {
    name: string;
    type: string | null;
    avatar: string | null;
  } | null;
  borrowedAt: string | null;
  dueDate: string | null;
  status: "BORROWED" | "DUE_SOON" | "DUE_TODAY" | "OVERDUE";
  daysOverdue: number;
};

export type BorrowedBooksResponse = {
  loans: BorrowedBooksLoan[];
  summary: {
    totalBorrowed: number;
    dueSoon: number;
    overdue: number;
    dueToday: number;
  };
  pagination: {
    page: number;
    pageSize: number;
    totalCount: number;
    totalPages: number;
  };
};

export type BorrowerStatus = {
  label: string;
  className: string;
};

export function getCurrentBorrowerFullName(user: CurrentBorrower["user"]): string {
  if (!user) return "Unknown member";
  return [user.firstName.trim(), user.lastName.trim(), user.suffix?.trim() || ""]
    .filter(Boolean)
    .join(" ") || "Unknown member";
}

export function getCurrentBorrowerInitials(user: CurrentBorrower["user"]): string {
  if (!user) return "U";
  return `${user.firstName.trim().charAt(0)}${user.lastName.trim().charAt(0)}`.toUpperCase() || "U";
}

export function getCurrentBorrowerStatus(
  dueDateValue: string | null,
  now: Date = new Date()
): BorrowerStatus {
  const dueDate = dueDateValue ? new Date(dueDateValue) : null;
  if (!dueDate || Number.isNaN(dueDate.getTime())) {
    return { label: "Borrowed", className: "bg-blue-500/15 text-blue-300" };
  }

  const daysUntilDue = calendarDayDifference(manilaDateKey(now), manilaDateKey(dueDate));
  if (daysUntilDue < 0) {
    const daysOverdue = Math.abs(daysUntilDue);
    return {
      label: `Overdue · ${daysOverdue} ${daysOverdue === 1 ? "day" : "days"}`,
      className: "bg-red-500/15 text-red-400",
    };
  }
  if (daysUntilDue <= 2) {
    return { label: "Due soon", className: "bg-amber-500/15 text-amber-300" };
  }
  return { label: "Borrowed", className: "bg-blue-500/15 text-blue-300" };
}

export function formatCurrentBorrowerDueDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function manilaDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value || "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function calendarDayDifference(from: string, to: string): number {
  const fromDay = Date.parse(`${from}T00:00:00Z`);
  const toDay = Date.parse(`${to}T00:00:00Z`);
  return Math.round((toDay - fromDay) / 86_400_000);
}

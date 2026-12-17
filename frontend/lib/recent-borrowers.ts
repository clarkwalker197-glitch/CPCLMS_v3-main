export type RecentBorrower = {
  id: string;
  borrowDate: string;
  dueDate: string | null;
  status: "ACTIVE" | "OVERDUE" | "RETURNED" | "MISSING";
  user: {
    firstName: string;
    lastName: string;
    suffix: string | null;
    avatar: string | null;
  } | null;
};

export type RecentBorrowersResponse = {
  borrowers: RecentBorrower[];
  totalCount: number;
};

export type BorrowerStatus = {
  label: string;
  className: string;
};

export function getBorrowerFullName(user: RecentBorrower["user"]): string {
  if (!user) return "Unknown member";
  return [user.firstName.trim(), user.lastName.trim(), user.suffix?.trim() || ""]
    .filter(Boolean)
    .join(" ") || "Unknown member";
}

export function getBorrowerInitials(user: RecentBorrower["user"]): string {
  if (!user) return "U";
  return `${user.firstName.trim().charAt(0)}${user.lastName.trim().charAt(0)}`.toUpperCase() || "U";
}

export function getBorrowerStatus(
  status: RecentBorrower["status"],
  dueDateValue: string | null,
  now: Date = new Date()
): BorrowerStatus {
  if (status === "RETURNED") {
    return { label: "Returned", className: "bg-emerald-500/15 text-emerald-400" };
  }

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

export function formatBorrowerDueDate(value: string | null): string | null {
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

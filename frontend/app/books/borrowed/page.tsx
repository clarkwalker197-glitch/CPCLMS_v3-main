"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  BookMarked,
  BookOpen,
  CalendarDays,
  Clock3,
  RefreshCw,
  Search,
} from "lucide-react";
import HeaderUserActions from "@/components/HeaderUserActions";
import MediaImage from "@/components/MediaImage";
import Pagination from "@/components/Pagination";
import ProtectedRoute from "@/components/ProtectedRoute";
import Sidebar from "@/components/Sidebar";
import api from "@/lib/api";
import type { BorrowedBooksResponse, BorrowedBooksLoan } from "@/lib/current-borrowers";

type BorrowedStatus = "all" | "borrowed" | "dueSoon" | "dueToday" | "overdue";
type BorrowedSort = "dueEarliest" | "dueLatest" | "borrowerAz" | "bookTitleAz";

const VALID_STATUSES: BorrowedStatus[] = ["all", "borrowed", "dueSoon", "dueToday", "overdue"];
const VALID_SORTS: BorrowedSort[] = ["dueEarliest", "dueLatest", "borrowerAz", "bookTitleAz"];
const VALID_PAGE_SIZES = [10, 15, 20, 25, 50, 100];

type BorrowedQuery = {
  page: number;
  pageSize: number;
  search: string;
  status: BorrowedStatus;
  sort: BorrowedSort;
};

function parseQuery(searchParams: URLSearchParams): BorrowedQuery {
  const parsedPage = Number.parseInt(searchParams.get("page") || "1", 10);
  const parsedPageSize = Number.parseInt(searchParams.get("pageSize") || "20", 10);
  const status = searchParams.get("status") as BorrowedStatus | null;
  const sort = searchParams.get("sort") as BorrowedSort | null;
  return {
    page: Number.isSafeInteger(parsedPage) && parsedPage > 0 ? Math.min(parsedPage, 1_000_000) : 1,
    pageSize: VALID_PAGE_SIZES.includes(parsedPageSize) ? parsedPageSize : 20,
    search: (searchParams.get("search") || "").slice(0, 120),
    status: status && VALID_STATUSES.includes(status) ? status : "all",
    sort: sort && VALID_SORTS.includes(sort) ? sort : "dueEarliest",
  };
}

function PageFallback() {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8" aria-label="Loading borrowed books">
        <div className="h-8 w-56 animate-pulse rounded bg-zinc-800" />
        <div className="mt-8 h-32 animate-pulse rounded-2xl bg-zinc-900" />
        <div className="mt-5 h-96 animate-pulse rounded-2xl bg-zinc-900" />
      </div>
    </div>
  );
}

export default function BorrowedBooksPage() {
  return (
    <ProtectedRoute roles={["LIBRARIAN"]}>
      <Suspense fallback={<PageFallback />}>
        <BorrowedBooksContent />
      </Suspense>
    </ProtectedRoute>
  );
}

function BorrowedBooksContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryString = searchParams.toString();
  const query = useMemo(() => parseQuery(new URLSearchParams(queryString)), [queryString]);
  const [requestState, setRequestState] = useState<{
    key: string;
    status: "loading" | "success" | "error";
    data: BorrowedBooksResponse | null;
    error: string;
  }>({ key: "", status: "loading", data: null, error: "" });
  const [retryCount, setRetryCount] = useState(0);
  const requestKey = JSON.stringify([query.page, query.pageSize, query.search, query.status, query.sort, retryCount]);

  useEffect(() => {
    const controller = new AbortController();

    api.getCurrentlyBorrowedBooks({
      page: String(query.page),
      pageSize: String(query.pageSize),
      search: query.search,
      status: query.status,
      sort: query.sort,
    }, controller.signal).then((response) => {
      if (controller.signal.aborted) return;
      if (!response.success || !response.data) {
        setRequestState({
          key: requestKey,
          status: "error",
          data: null,
          error: response.error || "Couldn't load borrowed books.",
        });
        return;
      }
      setRequestState({ key: requestKey, status: "success", data: response.data, error: "" });
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      setRequestState({
        key: requestKey,
        status: "error",
        data: null,
        error: error instanceof Error ? error.message : "Couldn't load borrowed books.",
      });
    });

    return () => controller.abort();
  }, [query.page, query.pageSize, query.search, query.sort, query.status, requestKey]);

  const updateQuery = (updates: Partial<BorrowedQuery>, replace = false) => {
    const next = new URLSearchParams(queryString);
    const merged = { ...query, ...updates };
    const values: Record<keyof BorrowedQuery, string> = {
      page: String(merged.page),
      pageSize: String(merged.pageSize),
      search: merged.search,
      status: merged.status,
      sort: merged.sort,
    };
    (Object.keys(values) as Array<keyof BorrowedQuery>).forEach((key) => {
      const defaultValue = key === "page" ? "1"
        : key === "pageSize" ? "20"
          : key === "status" ? "all"
            : key === "sort" ? "dueEarliest"
              : "";
      if (values[key] === defaultValue) next.delete(key);
      else next.set(key, values[key]);
    });
    const href = `/books/borrowed${next.toString() ? `?${next.toString()}` : ""}`;
    if (replace) router.replace(href, { scroll: false });
    else router.push(href, { scroll: false });
  };

  const data = requestState.key === requestKey ? requestState.data : null;
  const loading = requestState.key !== requestKey || requestState.status === "loading";
  const hasError = requestState.key === requestKey && requestState.status === "error";
  const summary = data?.summary;
  const loans = data?.loans || [];
  const hasCriteria = Boolean(query.search.trim()) || query.status !== "all";
  const noBorrowedBooks = data?.pagination.totalCount === 0
    && summary?.totalBorrowed === 0
    && !hasCriteria;

  return (
    <div className="flex min-h-screen min-w-0 bg-zinc-950 text-zinc-100">
      <Sidebar />
      <main className="min-w-0 flex-1">
        <div className="mx-auto flex min-h-screen max-w-7xl flex-col px-4 py-6 pb-[calc(7rem+min(env(safe-area-inset-bottom),2rem))] sm:px-6 sm:py-8 lg:px-8 lg:pb-8">
          <div className="mb-6 flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-blue-400">Books</p>
              <h1 className="mt-1 text-2xl font-bold text-white sm:text-3xl">Borrowed Books</h1>
              <p className="mt-2 text-sm text-zinc-400">
                Track books currently on loan, their borrowers, and due dates.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setRetryCount((count) => count + 1)}
                disabled={loading}
                aria-label="Refresh borrowed books"
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-sm font-medium text-zinc-300 transition-colors hover:border-zinc-700 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
              <HeaderUserActions />
            </div>
          </div>

          <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
            <SummaryCard
              label="Total Borrowed"
              value={summary?.totalBorrowed}
              icon={BookMarked}
              selected={query.status === "all"}
              onClick={() => updateQuery({ status: "all", page: 1 })}
              loading={loading}
            />
            <SummaryCard
              label="Due Soon"
              value={summary?.dueSoon}
              icon={Clock3}
              selected={query.status === "dueSoon"}
              onClick={() => updateQuery({ status: "dueSoon", page: 1 })}
              loading={loading}
            />
            <SummaryCard
              label="Overdue"
              value={summary?.overdue}
              icon={AlertTriangle}
              selected={query.status === "overdue"}
              onClick={() => updateQuery({ status: "overdue", page: 1 })}
              loading={loading}
              tone="red"
            />
            <SummaryCard
              label="Due Today"
              value={summary?.dueToday}
              icon={CalendarDays}
              selected={query.status === "dueToday"}
              onClick={() => updateQuery({ status: "dueToday", page: 1 })}
              loading={loading}
              tone="amber"
            />
          </div>

          <section aria-label="Borrowed book filters" className="mb-5 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4">
            <div className="grid gap-3 lg:grid-cols-[minmax(15rem,1fr)_12rem_16rem]">
              <label className="relative block min-w-0">
                <span className="sr-only">Search title, accession number, or borrower name</span>
                <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type="search"
                  value={query.search}
                  onChange={(event) => updateQuery({ search: event.target.value.slice(0, 120), page: 1 }, true)}
                  placeholder="Search title, accession no., borrower..."
                  className="h-11 w-full rounded-xl border border-zinc-700 bg-zinc-950 pl-10 pr-3 text-sm text-white outline-none placeholder:text-zinc-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30"
                />
              </label>
              <label className="block min-w-0">
                <span className="sr-only">Filter by due status</span>
                <select
                  value={query.status}
                  onChange={(event) => updateQuery({ status: event.target.value as BorrowedStatus, page: 1 })}
                  className="h-11 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-200 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30"
                >
                  <option value="all">All statuses</option>
                  <option value="borrowed">Borrowed</option>
                  <option value="dueSoon">Due soon</option>
                  <option value="dueToday">Due today</option>
                  <option value="overdue">Overdue</option>
                </select>
              </label>
              <label className="block min-w-0">
                <span className="sr-only">Sort borrowed books</span>
                <select
                  value={query.sort}
                  onChange={(event) => updateQuery({ sort: event.target.value as BorrowedSort, page: 1 })}
                  className="h-11 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-200 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30"
                >
                  <option value="dueEarliest">Due date earliest first</option>
                  <option value="dueLatest">Due date latest first</option>
                  <option value="borrowerAz">Borrower A–Z</option>
                  <option value="bookTitleAz">Book title A–Z</option>
                </select>
              </label>
            </div>
          </section>

          <div className="mb-3 min-h-5 text-sm text-zinc-400" aria-live="polite" aria-atomic="true">
            {loading ? "Loading borrowed books…" : data
              ? `${data.pagination.totalCount} result${data.pagination.totalCount === 1 ? "" : "s"}`
              : ""}
          </div>

          {hasError ? (
            <div role="alert" className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-center">
              <p className="text-sm text-red-300">Couldn&apos;t load borrowed books.</p>
              {requestState.error && <p className="mt-1 break-words text-xs text-red-300/80">{requestState.error}</p>}
              <button
                type="button"
                onClick={() => setRetryCount((count) => count + 1)}
                className="mt-4 rounded-lg border border-red-400/40 px-4 py-2 text-sm font-medium text-red-200 transition-colors hover:bg-red-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
              >
                Retry
              </button>
            </div>
          ) : loading ? (
            <BorrowedBooksSkeleton />
          ) : loans.length === 0 ? (
            <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900/60 px-6 text-center">
              <BookOpen aria-hidden="true" className="h-10 w-10 text-zinc-600" />
              <h2 className="mt-4 text-base font-semibold text-zinc-200">
                {noBorrowedBooks ? "No borrowed books right now" : "No results for these filters"}
              </h2>
              {!noBorrowedBooks && (
                <p className="mt-1 text-sm text-zinc-500">Try changing your search or filters.</p>
              )}
            </div>
          ) : (
            <>
              <div className="hidden overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/70 lg:block">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[980px] text-left text-sm">
                    <caption className="sr-only">Currently borrowed books, borrowers, due dates, and loan status</caption>
                    <thead className="border-b border-zinc-800 bg-zinc-900 text-xs uppercase tracking-wide text-zinc-400">
                      <tr>
                        <th scope="col" className="px-4 py-3">Book</th>
                        <th scope="col" className="px-4 py-3">Borrower</th>
                        <th scope="col" className="px-4 py-3">Borrowed</th>
                        <th scope="col" className="px-4 py-3">Due date</th>
                        <th scope="col" className="px-4 py-3">Status</th>
                        <th scope="col" className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/80">
                      {loans.map((loan) => <BorrowedBookTableRow key={loan.id} loan={loan} />)}
                    </tbody>
                  </table>
                </div>
              </div>
              <ul className="space-y-3 lg:hidden" aria-label="Currently borrowed books">
                {loans.map((loan) => <BorrowedBookCard key={loan.id} loan={loan} />)}
              </ul>
              <Pagination
                currentPage={query.page}
                totalItems={data?.pagination.totalCount ?? 0}
                pageSize={query.pageSize}
                itemLabel="borrowed books"
                pageSizeOptions={VALID_PAGE_SIZES}
                onPageChange={(page) => updateQuery({ page })}
                onPageSizeChange={(pageSize) => updateQuery({ page: 1, pageSize })}
              />
            </>
          )}
        </div>
      </main>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  icon: Icon,
  selected,
  loading,
  onClick,
  tone = "blue",
}: {
  label: string;
  value?: number;
  icon: typeof BookMarked;
  selected: boolean;
  loading: boolean;
  onClick: () => void;
  tone?: "blue" | "red" | "amber";
}) {
  const accents = {
    blue: "bg-blue-500/15 text-blue-300",
    red: "bg-red-500/15 text-red-300",
    amber: "bg-amber-500/15 text-amber-300",
  };
  const border = selected ? "border-blue-500/70 ring-1 ring-blue-500/30" : "border-zinc-800 hover:border-zinc-700";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`min-w-0 rounded-2xl border bg-zinc-900/70 p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 sm:p-4 ${border}`}
    >
      <span className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ${accents[tone]}`}>
        <Icon aria-hidden="true" className="h-4 w-4" />
      </span>
      <span className="mt-3 block truncate text-2xl font-bold text-white">
        {loading ? <span className="inline-block h-7 w-10 animate-pulse rounded bg-zinc-800" /> : value ?? "—"}
      </span>
      <span className="mt-1 block truncate text-xs font-medium text-zinc-400 sm:text-sm">{label}</span>
    </button>
  );
}

function BorrowedBookTableRow({ loan }: { loan: BorrowedBooksLoan }) {
  const title = loan.book?.title || "Unknown book";
  const bookUrl = loan.bookId && !loan.bookDeleted ? `/books?bookId=${encodeURIComponent(loan.bookId)}` : null;
  return (
    <tr className={loan.status === "OVERDUE" ? "bg-red-500/[0.06] hover:bg-red-500/10" : "hover:bg-zinc-800/40"}>
      <td className="max-w-72 px-4 py-3">
        <BookIdentity loan={loan} />
      </td>
      <td className="max-w-60 px-4 py-3">
        <BorrowerIdentity loan={loan} />
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-zinc-400">{formatDate(loan.borrowedAt)}</td>
      <td className="whitespace-nowrap px-4 py-3 text-zinc-300">{formatDate(loan.dueDate)}</td>
      <td className="px-4 py-3"><StatusChip loan={loan} /></td>
      <td className="px-4 py-3 text-right">
        {bookUrl ? <ViewBookLink href={bookUrl} title={title} /> : <span className="text-xs text-zinc-500">Book unavailable</span>}
      </td>
    </tr>
  );
}

function BorrowedBookCard({ loan }: { loan: BorrowedBooksLoan }) {
  const title = loan.book?.title || "Unknown book";
  const bookUrl = loan.bookId && !loan.bookDeleted ? `/books?bookId=${encodeURIComponent(loan.bookId)}` : null;
  return (
    <li className={`min-w-0 rounded-2xl border bg-zinc-900/70 p-4 ${loan.status === "OVERDUE" ? "border-red-500/40" : "border-zinc-800"}`}>
      <div className="flex min-w-0 items-start gap-3">
        <BookIdentity loan={loan} compact />
        <div className="shrink-0"><StatusChip loan={loan} /></div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 border-t border-zinc-800 pt-3 text-sm">
        <div>
          <p className="text-xs text-zinc-500">Borrower</p>
          <div className="mt-1"><BorrowerIdentity loan={loan} compact /></div>
        </div>
        <div>
          <p className="text-xs text-zinc-500">Borrowed</p>
          <p className="mt-1 text-zinc-300">{formatDate(loan.borrowedAt)}</p>
        </div>
        <div className="col-span-2">
          <p className="text-xs text-zinc-500">Due date</p>
          <p className="mt-1 text-zinc-200">{formatDate(loan.dueDate)}</p>
        </div>
      </div>
      <div className="mt-3 border-t border-zinc-800 pt-3">
        {bookUrl ? <ViewBookLink href={bookUrl} title={title} /> : <span className="text-xs text-zinc-600">Book unavailable</span>}
      </div>
    </li>
  );
}

function BookIdentity({ loan, compact = false }: { loan: BorrowedBooksLoan; compact?: boolean }) {
  const title = loan.book?.title || "Unknown book";
  return (
    <div className="flex min-w-0 items-center gap-3">
      <div className={`flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-blue-500/10 ${compact ? "h-12 w-10" : "h-14 w-11"}`}>
        <MediaImage
          src={loan.book?.coverImage}
          alt=""
          className="h-full w-full object-cover"
          fallback={<BookOpen aria-hidden="true" className="h-5 w-5 text-blue-300/70" />}
        />
      </div>
      <div className="min-w-0">
        <p className="truncate font-medium text-zinc-100" title={title}>{title}</p>
        <p className="truncate text-xs text-zinc-400" title={loan.book?.author || undefined}>{loan.book?.author || "Author unavailable"}</p>
        <p className="truncate text-xs text-zinc-500">Accession: {loan.book?.accessionNo || "—"}</p>
      </div>
    </div>
  );
}

function BorrowerIdentity({ loan, compact = false }: { loan: BorrowedBooksLoan; compact?: boolean }) {
  const name = loan.member?.name || "Unknown member";
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "U";
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-indigo-500/15 text-[11px] font-semibold text-indigo-300">
        <MediaImage
          src={loan.member?.avatar}
          alt={name}
          className="h-full w-full object-cover"
          fallback={loan.member ? <span aria-hidden="true">{initials}</span> : <span aria-hidden="true">?</span>}
        />
      </div>
      <div className="min-w-0">
        <p className={`truncate font-medium text-zinc-100 ${compact ? "text-sm" : "text-sm"}`} title={name}>{name}</p>
        {loan.member?.type && <p className="truncate text-xs capitalize text-zinc-500">{loan.member.type.toLowerCase()}</p>}
      </div>
    </div>
  );
}

function StatusChip({ loan }: { loan: BorrowedBooksLoan }) {
  const chip = {
    BORROWED: { label: "Borrowed", classes: "bg-blue-500/15 text-blue-300" },
    DUE_SOON: { label: "Due soon", classes: "bg-amber-500/15 text-amber-300" },
    DUE_TODAY: { label: "Due today", classes: "bg-orange-500/15 text-orange-300" },
    OVERDUE: {
      label: `Overdue · ${loan.daysOverdue} ${loan.daysOverdue === 1 ? "day" : "days"} overdue`,
      classes: "bg-red-500/15 text-red-300",
    },
  }[loan.status];
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${chip.classes}`}>{chip.label}</span>;
}

function ViewBookLink({ href, title }: { href: string; title: string }) {
  return (
    <Link
      href={href}
      aria-label={`View details for ${title}`}
      className="inline-flex min-h-9 items-center justify-center rounded-lg border border-blue-500/30 px-3 text-xs font-semibold text-blue-300 transition-colors hover:bg-blue-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
    >
      View book
    </Link>
  );
}

function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function BorrowedBooksSkeleton() {
  return (
    <>
      <div className="hidden overflow-hidden rounded-2xl border border-zinc-800 lg:block" role="status" aria-label="Loading borrowed book rows" aria-busy="true">
        {Array.from({ length: 8 }, (_, index) => (
          <div key={index} className="flex h-[76px] items-center gap-5 border-b border-zinc-800/70 px-4">
            <div className="h-12 w-64 animate-pulse rounded-lg bg-zinc-800" />
            <div className="h-10 w-48 animate-pulse rounded-lg bg-zinc-800" />
            <div className="h-5 w-24 animate-pulse rounded bg-zinc-800" />
            <div className="h-5 w-24 animate-pulse rounded bg-zinc-800" />
          </div>
        ))}
      </div>
      <div className="space-y-3 lg:hidden" role="status" aria-label="Loading borrowed book cards" aria-busy="true">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="h-48 animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900/70" />
        ))}
      </div>
    </>
  );
}

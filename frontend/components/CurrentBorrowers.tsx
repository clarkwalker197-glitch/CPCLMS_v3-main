"use client";

import { useEffect, useState } from "react";
import { UserRound } from "lucide-react";
import MediaImage from "@/components/MediaImage";
import api from "@/lib/api";
import {
  formatCurrentBorrowerDueDate,
  getCurrentBorrowerFullName,
  getCurrentBorrowerInitials,
  getCurrentBorrowerStatus,
  type CurrentBorrower,
} from "@/lib/current-borrowers";

type LoadState = {
  bookId: string;
  status: "loading" | "success" | "error";
  borrowers: CurrentBorrower[];
  totalCount: number;
};

const EMPTY_BORROWERS: CurrentBorrower[] = [];

export function CurrentBorrowers({ bookId }: { bookId: string }) {
  const [retryCount, setRetryCount] = useState(0);
  const [loadState, setLoadState] = useState<LoadState>({
    bookId,
    status: "loading",
    borrowers: EMPTY_BORROWERS,
    totalCount: 0,
  });
  const stateMatchesBook = loadState.bookId === bookId;
  const isLoading = !stateMatchesBook || loadState.status === "loading";

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    api.getCurrentBorrowers(bookId, controller.signal).then((response) => {
      if (!active || controller.signal.aborted) return;
      if (!response.success || !response.data) {
        setLoadState({
          bookId,
          status: "error",
          borrowers: EMPTY_BORROWERS,
          totalCount: 0,
        });
        return;
      }
      setLoadState({
        bookId,
        status: "success",
        borrowers: response.data.borrowers,
        totalCount: response.data.totalCount,
      });
    }).catch(() => {
      if (active && !controller.signal.aborted) {
        setLoadState({
          bookId,
          status: "error",
          borrowers: EMPTY_BORROWERS,
          totalCount: 0,
        });
      }
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [bookId, retryCount]);

  const retry = () => {
    setLoadState({
      bookId,
      status: "loading",
      borrowers: EMPTY_BORROWERS,
      totalCount: 0,
    });
    setRetryCount((count) => count + 1);
  };
  const sectionTitle = loadState.totalCount > 1 ? "Current Borrowers" : "Current Borrower";

  return (
    <section aria-labelledby="current-borrowers-title" className="mt-6">
      <div className="mb-3 flex items-center gap-2">
        <h2 id="current-borrowers-title" className="text-sm font-semibold text-zinc-200">
          {sectionTitle}
        </h2>
        {!isLoading && loadState.status === "success" && loadState.totalCount > 1 && (
          <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-xs font-medium text-zinc-400">
            {loadState.totalCount}
          </span>
        )}
      </div>

      {isLoading ? (
        <div role="status" aria-label="Loading current borrowers" aria-busy="true" className="space-y-3">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3">
              <div className="h-10 w-10 shrink-0 animate-pulse rounded-full bg-zinc-800" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="h-3 w-2/3 animate-pulse rounded bg-zinc-800" />
                <div className="h-3 w-1/3 animate-pulse rounded bg-zinc-800" />
              </div>
              <div className="h-5 w-16 animate-pulse rounded-full bg-zinc-800" />
            </div>
          ))}
        </div>
      ) : loadState.status === "error" ? (
        <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
          <p>Couldn&apos;t load current borrower</p>
          <button
            type="button"
            onClick={retry}
            aria-label="Retry loading current borrowers"
            className="mt-2 rounded-lg border border-red-400/30 px-3 py-1.5 text-xs font-medium text-red-200 transition-colors hover:bg-red-500/10"
          >
            Retry
          </button>
        </div>
      ) : loadState.borrowers.length === 0 ? (
        <p className="rounded-xl border border-zinc-800 bg-zinc-900/60 px-4 py-5 text-center text-sm text-zinc-500">
          No current borrower
        </p>
      ) : (
        <ul className="space-y-2">
          {loadState.borrowers.map((borrower) => (
            <BorrowerRow key={borrower.id} borrower={borrower} />
          ))}
        </ul>
      )}
    </section>
  );
}

function BorrowerRow({ borrower }: { borrower: CurrentBorrower }) {
  const memberName = getCurrentBorrowerFullName(borrower.user);
  const initials = getCurrentBorrowerInitials(borrower.user);
  const status = getCurrentBorrowerStatus(borrower.dueDate);
  const dueDate = formatCurrentBorrowerDueDate(borrower.dueDate);

  return (
    <li className="flex min-w-0 items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-blue-500/15 text-xs font-semibold text-blue-300">
        <MediaImage
          src={borrower.user?.avatar}
          alt={memberName}
          className="h-full w-full object-cover"
          fallback={borrower.user ? (
            <span aria-hidden="true">{initials}</span>
          ) : (
            <UserRound aria-hidden="true" className="h-5 w-5" />
          )}
        />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-zinc-100" title={memberName}>
          {memberName}
        </p>
        <p className="mt-0.5 text-xs text-zinc-500">
          {dueDate ? `Due ${dueDate}` : "Due date unavailable"}
        </p>
      </div>
      <span className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-medium ${status.className}`}>
        {status.label}
      </span>
    </li>
  );
}

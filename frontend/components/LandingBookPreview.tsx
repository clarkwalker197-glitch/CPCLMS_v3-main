"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen } from "lucide-react";
import MediaImage from "@/components/MediaImage";
import api from "@/lib/api";

type BookPreview = {
  id: string;
  title: string;
  author: string;
  coverImage: string | null;
  categoryName: string | null;
};

type LoadState =
  | { status: "loading"; books: BookPreview[] }
  | { status: "success"; books: BookPreview[] }
  | { status: "error"; books: BookPreview[] };

const EMPTY_BOOKS: BookPreview[] = [];

export default function LandingBookPreview() {
  const [retryCount, setRetryCount] = useState(0);
  const [state, setState] = useState<LoadState>({ status: "loading", books: EMPTY_BOOKS });

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const query = new URLSearchParams({
      sort: "createdAt",
      order: "desc",
      limit: "3",
    });

    api.get<unknown[]>(`/books?${query.toString()}`, {
      signal: controller.signal,
      cache: "no-store",
    }).then((response) => {
      if (!active || controller.signal.aborted) return;
      if (!response.success || !Array.isArray(response.data)) {
        setState({ status: "error", books: EMPTY_BOOKS });
        return;
      }

      setState({
        status: "success",
        books: response.data
          .map(toBookPreview)
          .filter((book): book is BookPreview => book !== null)
          .slice(0, 3),
      });
    }).catch(() => {
      if (active && !controller.signal.aborted) {
        setState({ status: "error", books: EMPTY_BOOKS });
      }
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [retryCount]);

  const retry = () => {
    setState({ status: "loading", books: EMPTY_BOOKS });
    setRetryCount((count) => count + 1);
  };

  return (
    <section aria-labelledby="new-books-title" className="mt-16 sm:mt-20">
      <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-600 dark:text-blue-400">
            Fresh from the shelves
          </p>
          <h2 id="new-books-title" className="mt-2 text-2xl font-bold text-zinc-900 dark:text-white sm:text-3xl">
            New to the collection
          </h2>
        </div>
        <Link
          href="/books"
          className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-blue-700 hover:text-blue-800 dark:text-blue-300 dark:hover:text-blue-200"
        >
          View all books <ArrowRight aria-hidden="true" className="h-4 w-4" />
        </Link>
      </div>

      {state.status === "loading" ? (
        <div role="status" aria-label="Loading new books" aria-busy="true" className="grid gap-4 sm:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="h-52 rounded-2xl border border-zinc-800 bg-zinc-900/60 motion-safe:animate-pulse" />
          ))}
        </div>
      ) : state.status === "error" ? (
        <div role="alert" className="rounded-2xl border border-red-500/30 bg-red-500/10 p-5 text-sm text-red-700 dark:text-red-300">
          <p>New books could not be loaded.</p>
          <button
            type="button"
            onClick={retry}
            className="mt-3 min-h-10 rounded-lg border border-red-500/30 px-3 py-2 font-semibold hover:bg-red-500/10"
          >
            Retry
          </button>
        </div>
      ) : state.books.length === 0 ? (
        <p className="rounded-2xl border border-zinc-800 bg-zinc-900/60 px-5 py-6 text-sm text-zinc-600 dark:text-zinc-400">
          New additions will appear here as books are added to the collection.
        </p>
      ) : (
        <ul className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {state.books.map((book) => (
            <li key={book.id} className="min-w-0">
              <Link
                href="/books"
                aria-label={`Browse the catalog for ${book.title}`}
                className="group flex h-full min-h-52 w-full min-w-0 items-center gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 transition-colors hover:border-blue-500/40 hover:bg-zinc-900 motion-safe:transition-transform motion-safe:hover:-translate-y-1"
              >
                <div className="relative aspect-[3/4] w-20 shrink-0 overflow-hidden rounded-lg bg-zinc-800">
                  <MediaImage
                    src={book.coverImage}
                    alt={`Cover of ${book.title}`}
                    className="h-full w-full object-cover"
                    fallback={
                      <div className="flex h-full w-full items-center justify-center bg-blue-500/10 text-blue-500">
                        <BookOpen aria-hidden="true" className="h-7 w-7" />
                      </div>
                    }
                  />
                </div>
                <span className="min-w-0">
                  {book.categoryName && (
                    <span className="block truncate text-xs font-medium text-blue-700 dark:text-blue-300">
                      {book.categoryName}
                    </span>
                  )}
                  <span className="mt-1 block line-clamp-2 font-semibold text-zinc-900 group-hover:text-blue-700 dark:text-white dark:group-hover:text-blue-300">
                    {book.title}
                  </span>
                  <span className="mt-1 block truncate text-sm text-zinc-600 dark:text-zinc-400">
                    {book.author}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function toBookPreview(value: unknown): BookPreview | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.id !== "string" || typeof record.title !== "string" || typeof record.author !== "string") {
    return null;
  }
  const category = record.category;
  const categoryName = typeof category === "object" && category !== null && "name" in category
    ? category.name
    : null;

  return {
    id: record.id,
    title: record.title,
    author: record.author,
    coverImage: typeof record.coverImage === "string" ? record.coverImage : null,
    categoryName: typeof categoryName === "string" ? categoryName : null,
  };
}

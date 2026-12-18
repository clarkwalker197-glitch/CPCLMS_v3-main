"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, BookOpenCheck, Clock3 } from "lucide-react";

const borrowingSteps = [
  {
    number: "01",
    title: "Sign in",
    description: "Log in or create an account before placing a borrowing request.",
  },
  {
    number: "02",
    title: "Browse the catalog",
    description: "Explore the collection and choose the books you need.",
  },
  {
    number: "03",
    title: "Select your books",
    description: "Students may select up to 3 books; faculty may select up to 5.",
  },
  {
    number: "04",
    title: "Confirm your request",
    description:
      "Scan the generated QR code or enter the transaction code provided by the librarian to confirm your borrowing.",
  },
  {
    number: "05",
    title: "Enjoy reading and return on time",
    description: "Enjoy reading, and return the book on or before its due date.",
  },
];

export default function LandingVisitInfo() {
  const [currentPage, setCurrentPage] = useState(0);
  const visibleSteps = currentPage === 0
    ? borrowingSteps.slice(0, 3)
    : borrowingSteps.slice(3);
  const stepColumns = currentPage === 0
    ? "sm:grid-cols-2 lg:grid-cols-3"
    : "sm:grid-cols-2 lg:grid-cols-2";

  return (
    <section
      aria-labelledby="visit-title"
      className="grid gap-6 lg:grid-cols-[0.85fr_1.5fr]"
    >
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
          <Clock3 aria-hidden="true" className="h-5 w-5" />
        </div>
        <h2 id="visit-title" className="mt-5 text-xl font-bold text-zinc-900 dark:text-white">
          Plan your library visit
        </h2>
        <p className="mt-4 text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Library hours
        </p>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Monday-Friday, 8:00 a.m.-5:00 p.m.
        </p>
      </div>

      <div id="how-to-borrow" className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <BookOpenCheck aria-hidden="true" className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-600 dark:text-blue-400">
                Borrowing guide
              </p>
              <h2 className="mt-1 text-xl font-bold text-zinc-900 dark:text-white">
                Five simple steps
              </h2>
            </div>
          </div>
          <button
            type="button"
            aria-label={currentPage === 0 ? "Show steps 4 and 5" : "Back to steps 1 through 3"}
            aria-controls="borrowing-steps-list"
            title={currentPage === 0 ? "Show steps 4 and 5" : "Back to steps 1 through 3"}
            onClick={() => setCurrentPage(currentPage === 0 ? 1 : 0)}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-blue-500/40 bg-blue-500/10 text-blue-700 transition-colors hover:bg-blue-500/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 dark:text-blue-300"
          >
            {currentPage === 0 ? (
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            ) : (
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            )}
          </button>
        </div>
        <ol
          id="borrowing-steps-list"
          key={currentPage}
          aria-label={currentPage === 0 ? "Borrowing steps 1 through 3" : "Borrowing steps 4 and 5"}
          aria-live="polite"
          aria-relevant="additions removals"
          className={`borrowing-steps-page mt-6 grid min-w-0 grid-cols-1 gap-x-4 gap-y-5 ${stepColumns} ${
            currentPage === 0 ? "borrowing-steps-forward" : "borrowing-steps-back"
          }`}
        >
          {visibleSteps.map((step) => (
            <li
              key={step.number}
              className={`min-w-0 border-l-2 pl-4 ${
                step.number === borrowingSteps[borrowingSteps.length - 1].number
                  ? "border-blue-400/90"
                  : "border-blue-500/40"
              }`}
            >
              <span className="text-xs font-semibold tracking-wider text-blue-600 dark:text-blue-400">
                {step.number}
              </span>
              <h3 className="mt-1 text-sm font-semibold leading-5 text-zinc-900 dark:text-white">
                {step.title}
              </h3>
              <p className="mt-1 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                {step.description}
              </p>
            </li>
          ))}
        </ol>
      </div>
      <style jsx>{`
        @keyframes borrowing-steps-next {
          from {
            opacity: 0;
            transform: translateX(12px);
          }
          to {
            opacity: 1;
            transform: translateX(0);
          }
        }

        @keyframes borrowing-steps-previous {
          from {
            opacity: 0;
            transform: translateX(-12px);
          }
          to {
            opacity: 1;
            transform: translateX(0);
          }
        }

        .borrowing-steps-forward {
          animation: borrowing-steps-next 240ms ease-out both;
        }

        .borrowing-steps-back {
          animation: borrowing-steps-previous 240ms ease-out both;
        }

        @media (prefers-reduced-motion: reduce) {
          .borrowing-steps-forward,
          .borrowing-steps-back {
            animation: none;
          }
        }
      `}</style>
    </section>
  );
}

"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  QrCode,
  Send,
} from "lucide-react";
import LandingBookPreview from "@/components/LandingBookPreview";
import LandingVisitInfo from "@/components/LandingVisitInfo";
import { useAuth } from "@/lib/auth-context";
import styles from "./LandingExperience.module.css";

const features = [
  {
    title: "QR-Based Borrowing",
    description: "Confirm borrow requests quickly with secure QR codes.",
    icon: QrCode,
  },
  {
    title: "Borrow Requests & Approvals",
    description: "Keep requests and approvals organized in one workspace.",
    icon: Send,
  },
  {
    title: "Library Activity & Analytics",
    description: "Help the library team understand circulation and collection needs.",
    icon: BarChart3,
  },
  {
    title: "E-Books and Physical Books",
    description: "Discover academic resources across digital and physical formats.",
    icon: BookOpen,
  },
];

function StaffAvatar({
  name,
  initials,
  src,
  size,
  zoomOut = false,
}: {
  name: string;
  initials: string;
  src: string;
  size: "large" | "small";
  zoomOut?: boolean;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const sizeClass = size === "large" ? "h-36 w-36" : "h-24 w-24";
  const imageSize = size === "large" ? "144px" : "96px";

  return (
    <div className={`${sizeClass} relative mx-auto mb-3 shrink-0 overflow-hidden rounded-full bg-blue-500/10 ring-1 ring-blue-400/30`}>
      <span
        aria-hidden="true"
        className="absolute inset-0 flex items-center justify-center text-xl font-semibold text-blue-700 dark:text-blue-200"
      >
        {initials}
      </span>
      {!imageFailed && (
        <Image
          src={src}
          alt={name}
          fill
          sizes={imageSize}
          quality={75}
          className={`rounded-full object-cover ${zoomOut ? "scale-[0.9]" : ""}`}
          onError={() => setImageFailed(true)}
        />
      )}
    </div>
  );
}

export default function LandingExperience() {
  const { isAuthenticated, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && isAuthenticated) router.replace("/dashboard");
  }, [loading, isAuthenticated, router]);

  return (
    <div className="min-h-full bg-zinc-950 text-zinc-100">
      <header
        id="top"
        className={`${styles.hero} relative overflow-hidden border-b border-zinc-800`}
      >
        <div className="relative mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <a
            href="#main-content"
            className="sr-only rounded-md bg-white px-3 py-2 font-semibold text-blue-800 focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-20"
          >
            Skip to content
          </a>
          <nav aria-label="Main navigation" className="flex items-center justify-between gap-4">
            <Link href="/" aria-label="Cordova Public College Library home" className="flex min-w-0 items-center gap-3">
              <Image
                src="/CPClogo.png"
                alt="Cordova Public College logo"
                width={48}
                height={48}
                sizes="48px"
                quality={75}
                preload
                className="h-11 w-11 shrink-0 object-contain"
              />
              <span className="min-w-0">
                <span className="block truncate font-bold leading-tight text-white">
                  Cordova Public College
                </span>
                <span className="block text-xs text-blue-300">Library</span>
              </span>
            </Link>
          </nav>

          <div className="max-w-4xl py-20 sm:py-28">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-blue-500/25 bg-blue-500/10 px-3 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-300">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-blue-500 dark:bg-blue-400" />
              Your campus library, online and on campus
            </div>
            <h1 className="text-4xl font-bold leading-tight tracking-tight text-white sm:text-6xl">
              Cordova Public College
              <br />
              Library System
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-8 text-zinc-400 sm:text-lg">
              Discover physical and digital resources, see what is available, and start a borrowing request with the college library.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/books"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 transition-colors hover:bg-blue-700"
              >
                Browse Books <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900/70 px-5 py-3 text-sm font-semibold text-zinc-100 transition-colors hover:bg-zinc-800"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="inline-flex min-h-11 items-center justify-center rounded-xl px-5 py-3 text-sm font-semibold text-blue-700 transition-colors hover:text-blue-800 dark:text-blue-300 dark:hover:text-blue-200"
              >
                Create Account
              </Link>
            </div>
          </div>
        </div>
      </header>

      <div id="main-content" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
        <LandingVisitInfo />
        <LandingBookPreview />

        <section
          aria-labelledby="capabilities-title"
          className={`${styles.enter} mt-16 sm:mt-20`}
        >
          <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-600 dark:text-blue-400">
                Library services
              </p>
              <h2 id="capabilities-title" className="mt-2 text-2xl font-bold text-zinc-900 dark:text-white sm:text-3xl">
                A connected library for the campus
              </h2>
            </div>
            <p className="max-w-md text-sm leading-6 text-zinc-600 dark:text-zinc-400">
              Browse collections and use a coordinated system for borrowing and library support.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((feature) => {
              const Icon = feature.icon;
              return (
                <article
                  key={feature.title}
                  className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 transition-colors hover:border-blue-500/40 hover:bg-zinc-900 motion-safe:transition-transform motion-safe:hover:-translate-y-1"
                >
                  <div className="mb-5 flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                    <Icon aria-hidden="true" className="h-5 w-5" />
                  </div>
                  <h3 className="font-semibold text-zinc-900 dark:text-white">{feature.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                    {feature.description}
                  </p>
                </article>
              );
            })}
          </div>
        </section>

        <section
          id="staff"
          aria-labelledby="staff-title"
          className={`${styles.enter} mt-20 sm:mt-24`}
        >
          <div className="mb-10 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-600 dark:text-blue-400">
              Library staff
            </p>
            <h2 id="staff-title" className="mt-2 text-2xl font-bold text-zinc-900 dark:text-white sm:text-3xl">
              Meet the library team
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-zinc-600 dark:text-zinc-400">
              Cordova Public College Library is led by the School Librarian and supported by Assistant Librarians.
            </p>
          </div>

          <div className="mx-auto max-w-5xl">
            <article className="mx-auto flex max-w-xs flex-col items-center rounded-2xl border border-blue-500/25 bg-zinc-900/70 px-5 pt-5 pb-6 text-center shadow-lg shadow-blue-950/10 motion-safe:transition-transform motion-safe:hover:-translate-y-1">
              <StaffAvatar name="Rachel Delos Reyes" initials="RR" src="/rachel2026.png" size="large" zoomOut />
              <h3 className="rounded-full border border-blue-400/25 bg-blue-500/15 px-6 py-2 text-base font-semibold text-zinc-900 dark:text-white">
                Rachel Delos Reyes
              </h3>
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">School Librarian</p>
            </article>

            <div className="relative mt-8 grid grid-cols-1 gap-4 pl-6 before:absolute before:top-0 before:bottom-0 before:left-2 before:border-l before:border-blue-400/30 md:mt-8 md:grid-cols-3 md:gap-6 md:pt-6 md:pl-0 md:before:top-0 md:before:right-[16.666%] md:before:bottom-auto md:before:left-[16.666%] md:before:border-t md:before:border-l-0">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-8 left-1/2 hidden h-8 -translate-x-1/2 border-l border-blue-400/30 md:block"
              />
              <AssistantCard
                name="Clark Kent Periño"
                initials="CP"
                src="/sekey2.png"
              />
              <AssistantCard
                name="Desi Marie Birondo"
                initials="DB"
                src="/desii.png"
              />
              <AssistantCard
                name="Angela Vada Cañas"
                initials="AC"
                src="/angela.png"
              />
            </div>
          </div>
        </section>

        <section className="mt-16 rounded-2xl border border-blue-500/20 bg-blue-500/5 px-5 py-8 text-center sm:mt-20 sm:px-8">
          <h2 className="text-xl font-bold text-zinc-900 dark:text-white sm:text-2xl">
            Ready to find your next read?
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">
            Browse the collection as a visitor, then sign in when you are ready to request books.
          </p>
          <Link
            href="/books"
            className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
          >
            Explore the collection <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </section>
      </div>
    </div>
  );
}

function AssistantCard({
  name,
  initials,
  src,
}: {
  name: string;
  initials: string;
  src: string;
}) {
  return (
    <article className="relative flex min-h-60 w-full flex-col items-center rounded-2xl border border-zinc-800/80 bg-zinc-900/50 px-4 py-4 text-center transition-colors hover:border-blue-500/30 before:absolute before:top-1/2 before:-left-5 before:h-2 before:w-2 before:-translate-y-1/2 before:rounded-full before:border before:border-blue-400/60 before:bg-zinc-950 md:min-h-0 md:before:top-auto md:before:bottom-full md:before:left-1/2 md:before:h-6 md:before:w-px md:before:translate-y-0 md:before:rounded-none md:before:border-0 md:before:border-l md:before:border-blue-400/30 md:before:bg-transparent">
      <StaffAvatar name={name} initials={initials} src={src} size="small" />
      <h3 className="flex min-h-10 max-w-full items-center justify-center rounded-full border border-blue-400/20 bg-blue-500/10 px-4 py-2 text-sm font-semibold text-zinc-900 dark:text-white">
        {name}
      </h3>
      <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">Assistant Librarian</p>
    </article>
  );
}

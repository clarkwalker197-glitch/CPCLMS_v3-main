"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import { ArrowRight, BarChart3, BookOpen, QrCode, Send } from "lucide-react";

const features = [
  { title: "QR-Based Borrowing", description: "Approve and confirm borrow requests quickly with secure QR codes.", icon: QrCode },
  { title: "Borrow Requests & Approvals", description: "Track incoming requests and manage approvals from one workspace.", icon: Send },
  { title: "Real-Time Dashboard & Analytics", description: "See circulation activity, trends, overdue items, and key library metrics.", icon: BarChart3 },
  { title: "E-Books and Physical Books", description: "Manage the complete collection across digital and physical formats.", icon: BookOpen },
];

function StaffAvatar({ name, initials, src, size, zoomOut = false }: { name: string; initials: string; src?: string; size: string; zoomOut?: boolean }) {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <div className={`${size} relative mx-auto mb-3 shrink-0 overflow-hidden rounded-full bg-blue-500/10 ring-1 ring-blue-400/30`}>
      <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center text-xl font-semibold text-blue-200">
        {initials}
      </span>
      {src && !imageFailed && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={name}
          className={`absolute inset-0 h-full w-full rounded-full object-cover ${zoomOut ? "scale-[0.9]" : ""}`}
          onError={() => setImageFailed(true)}
        />
      )}
    </div>
  );
}

export default function Home() {
  const { isAuthenticated, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && isAuthenticated) router.replace("/dashboard");
  }, [loading, isAuthenticated, router]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-950">
        <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950">
      <header className="landing-hero relative overflow-hidden border-b border-zinc-800 bg-[#050a19] text-zinc-100">
        <video
          aria-hidden="true"
          autoPlay
          muted
          loop
          playsInline
          className="pointer-events-none absolute inset-0 z-0 h-full w-full object-cover opacity-[0.35]"
        >
          <source src="/videos/cpclms.mp4" type="video/mp4" />
        </video>
        <div className="absolute inset-0 z-[1] bg-[rgba(5,10,25,0.7)]" />
        <div className="absolute inset-0 z-[2] bg-[radial-gradient(circle_at_top_right,rgba(37,99,235,0.18),transparent_42%),radial-gradient(circle_at_bottom_left,rgba(14,165,233,0.08),transparent_36%)]" />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <nav className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/CPClogo.png" alt="Cordova Public College Logo" className="w-11 h-11 object-contain" />
              <div>
                <p className="font-bold text-white leading-tight">Cordova Public College</p>
                <p className="text-xs text-blue-300">Library Management System</p>
              </div>
            </div>
          </nav>

          <div className="max-w-4xl py-24 sm:py-32">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/25 bg-blue-500/10 px-3 py-1.5 text-xs font-medium text-blue-300 mb-6">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />
              Connected library operations
            </div>
            <h1 className="text-4xl sm:text-6xl font-bold tracking-tight leading-tight text-white">Cordova Public College <br></br> Library System</h1>
            <p className="mt-6 max-w-2xl text-base sm:text-lg leading-8 text-zinc-400">A modern library workspace for discovering books, managing borrow requests, coordinating approvals, and keeping academic resources accessible.</p>
            <div className="mt-9 flex flex-col sm:flex-row gap-3">
              <Link href="/login" className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 hover:bg-blue-700 transition-colors">Sign In <ArrowRight className="w-4 h-4" /></Link>
              <Link href="/register" className="inline-flex items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900/70 px-5 py-3 text-sm font-semibold text-zinc-200 hover:bg-zinc-800 hover:text-white transition-colors">Create Account</Link>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-400">System capabilities</p>
            <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-white">Everything the library team needs</h2>
          </div>
          <p className="max-w-md text-sm leading-6 text-zinc-500">One place for librarians, students, and faculty to keep borrowing simple and visible.</p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {features.map((feature) => {
            const Icon = feature.icon;
            return (
              <article key={feature.title} className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 hover:border-blue-500/40 hover:bg-zinc-900 transition-colors">
                <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-400 flex items-center justify-center mb-5"><Icon className="w-5 h-5" /></div>
                <h3 className="font-semibold text-white">{feature.title}</h3>
                <p className="mt-2 text-sm leading-6 text-zinc-500">{feature.description}</p>
              </article>
            );
          })}
        </div>

        {/* Library staff organization */}
        <section className="mt-20 sm:mt-24">
          <div className="text-center mb-10">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-400">
              Library Staff
            </p>
            <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-white">
              Meet the library team
            </h2>
            <p className="mt-3 max-w-xl mx-auto text-sm text-zinc-500">
              Cordova Public College Library — led by the School Librarian and supported by Assistant Librarians.
            </p>
          </div>

          <div className="mx-auto max-w-5xl">
            <article className="mx-auto flex max-w-xs flex-col items-center rounded-2xl border border-blue-500/25 bg-zinc-900/70 px-5 pt-5 pb-6 text-center shadow-lg shadow-blue-950/10">
              <StaffAvatar name="Rachel Delos Reyes" initials="RR" src="/rachel2026.png" size="h-36 w-36" zoomOut />
              <h3 className="rounded-full border border-blue-400/25 bg-blue-500/15 px-6 py-2 text-base font-semibold text-white">Rachel Delos Reyes</h3>
              <p className="mt-2 text-sm text-zinc-400">School Librarian</p>
            </article>

            <div className="relative mt-8 grid grid-cols-1 gap-4 md:mt-8 md:grid-cols-3 md:gap-6 md:pt-6 md:before:absolute md:before:left-[16.666%] md:before:right-[16.666%] md:before:top-0 md:before:border-t md:before:border-blue-400/30">
              <span aria-hidden="true" className="pointer-events-none absolute -top-8 left-1/2 hidden h-8 -translate-x-1/2 border-l border-blue-400/30 md:block" />
              <article className="relative flex w-full flex-col items-center rounded-2xl border border-zinc-800/80 bg-zinc-900/50 px-4 py-4 text-center transition-colors hover:border-blue-500/30 md:before:absolute md:before:bottom-full md:before:left-1/2 md:before:h-6 md:before:-translate-x-1/2 md:before:border-l md:before:border-blue-400/30">
                <StaffAvatar name="Clark Kent Periño" initials="CP" src="/sekey2.png" size="h-24 w-24" />
                <h3 className="rounded-full border border-blue-400/20 bg-blue-500/10 px-5 py-2 text-sm font-semibold text-white">Clark Kent Periño</h3>
                <p className="mt-2 text-sm text-zinc-500">Assistant Librarian</p>
              </article>
              <article className="relative flex w-full flex-col items-center rounded-2xl border border-zinc-800/80 bg-zinc-900/50 px-4 py-4 text-center transition-colors hover:border-blue-500/30 md:before:absolute md:before:bottom-full md:before:left-1/2 md:before:h-6 md:before:-translate-x-1/2 md:before:border-l md:before:border-blue-400/30">
                <StaffAvatar name="Desi Marie Birondo" initials="DB" src="/desii.png" size="h-24 w-24" />
                <h3 className="rounded-full border border-blue-400/20 bg-blue-500/10 px-5 py-2 text-sm font-semibold text-white">Desi Marie Birondo</h3>
                <p className="mt-2 text-sm text-zinc-500">Assistant Librarian</p>
              </article>
              <article className="relative flex w-full flex-col items-center rounded-2xl border border-zinc-800/80 bg-zinc-900/50 px-4 py-4 text-center transition-colors hover:border-blue-500/30 md:before:absolute md:before:bottom-full md:before:left-1/2 md:before:h-6 md:before:-translate-x-1/2 md:before:border-l md:before:border-blue-400/30">
                <StaffAvatar name="Angela Vada Cañas" initials="AC" src="/angela.png" size="h-24 w-24" />
                <h3 className="rounded-full border border-blue-400/20 bg-blue-500/10 px-5 py-2 text-sm font-semibold text-white">Angela Vada Cañas</h3>
                <p className="mt-2 text-sm text-zinc-500">Assistant Librarian</p>
              </article>
            </div>
          </div>
        </section>
      </main>

    </div>
  );
}

"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/lib/auth-context";
import ProtectedRoute from "@/components/ProtectedRoute";
import Sidebar from "@/components/Sidebar";
import HeaderUserActions from "@/components/HeaderUserActions";
import ResponsiveTable from "@/components/ResponsiveTable";
import { StatCard } from "@/components/StatCard";
import BorrowHistoryCard from "@/components/BorrowHistoryCard";
import api from "@/lib/api";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { offlineDb } from "@/lib/offline-db";
import {
  Users,
  Library,
  BookMarked,
  AlertTriangle,
} from "lucide-react";

async function loadAvailablePhysicalCopies(): Promise<number> {
  const firstResponse = await api.getBooks({ page: "1", limit: "100" });
  if (!firstResponse.success) {
    throw new Error(firstResponse.error || "Could not load the physical book inventory.");
  }

  const totalPages = firstResponse.meta?.totalPages ?? 1;
  const additionalResponses = await Promise.all(
    Array.from({ length: Math.max(0, totalPages - 1) }, (_, index) =>
      api.getBooks({ page: String(index + 2), limit: "100" }),
    ),
  );
  const responses = [firstResponse, ...additionalResponses];
  const failedResponse = responses.find((response) => !response.success);
  if (failedResponse) {
    throw new Error(failedResponse.error || "Could not load the complete physical book inventory.");
  }

  return responses
    .flatMap((response) => response.data || [])
    .reduce((total, book) => {
      const copies = Number(book.availableCopies ?? 0);
      if (!Number.isFinite(copies) || copies < 0) {
        throw new Error("The physical book inventory contains an invalid available-copy count.");
      }
      return total + copies;
    }, 0);
}

const statusBadge: Record<string, string> = {
  ACTIVE: "bg-blue-500/15 text-blue-400 ring-blue-500/30",
  RETURNED: "bg-emerald-500/15 text-emerald-400 ring-emerald-500/30",
  OVERDUE: "bg-red-500/15 text-red-400 ring-red-500/30",
  MISSING: "bg-amber-500/15 text-amber-300 ring-amber-500/30",
  PENDING: "bg-amber-500/15 text-amber-400 ring-amber-500/30",
  APPROVED: "bg-emerald-500/15 text-emerald-400 ring-emerald-500/30",
  REJECTED: "bg-red-500/15 text-red-400 ring-red-500/30",
  CANCELLED: "bg-zinc-500/15 text-zinc-400 ring-zinc-500/30",
};
const statusLabel: Record<string, string> = {
  MISSING: "Missing",
};

export default function DashboardPage() {
  return (
    <ProtectedRoute>
      <DashboardPageContent />
    </ProtectedRoute>
  );
}

function DashboardPageContent() {
  const { user } = useAuth();
  const router = useRouter();
  const [stats, setStats] = useState<any>(null);
  const [recentTransactions, setRecentTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showingCached, setShowingCached] = useState(false);
  const [inventoryMetricError, setInventoryMetricError] = useState("");

  useEffect(() => {
    if (user && user.role !== "LIBRARIAN") {
      router.replace("/student/dashboard");
      return;
    }

    async function load() {
      try {
        const cachedDashboard = user?.id ? await offlineDb.dashboard.get(user.id) : undefined;
        if (cachedDashboard?.snapshot) {
          setStats(cachedDashboard.snapshot);
          setShowingCached(true);
        }
        if (user?.id) {
          const cachedTransactions = await offlineDb.transactions
            .where("userId").equals(user.id).toArray();
          if (cachedTransactions.length) {
            const getBorrowTimestamp = (borrowDate: unknown) => {
              if (typeof borrowDate !== "string" && typeof borrowDate !== "number") return 0;
              const timestamp = new Date(borrowDate).getTime();
              return Number.isNaN(timestamp) ? 0 : timestamp;
            };
            setRecentTransactions(
              cachedTransactions
                .sort((a, b) =>
                  getBorrowTimestamp(b.borrowDate) - getBorrowTimestamp(a.borrowDate) ||
                  a.id.localeCompare(b.id),
                )
                .slice(0, 5),
            );
          }
        }
        if (!navigator.onLine) return;

        const [statsRes, txRes] = await Promise.all([
          api.getDashboardStats(),
          api.getTransactions({ limit: "5", sort: "borrowDate", order: "desc" }),
        ]);
        if (statsRes.success) {
          let dashboardStats = statsRes.data;
          if (typeof dashboardStats?.overview?.availablePhysicalCopies !== "number") {
            try {
              const availablePhysicalCopies = await loadAvailablePhysicalCopies();
              dashboardStats = {
                ...dashboardStats,
                overview: {
                  ...dashboardStats?.overview,
                  availablePhysicalCopies,
                },
              };
              setInventoryMetricError("");
            } catch (error) {
              setInventoryMetricError(
                error instanceof Error
                  ? `Physical copy count could not be loaded: ${error.message}`
                  : "Physical copy count could not be loaded.",
              );
            }
          } else {
            setInventoryMetricError("");
          }
          setStats(dashboardStats);
          setShowingCached(false);
          if (user?.id) {
            await offlineDb.dashboard.put({
              id: user.id,
              userId: user.id,
              snapshot: dashboardStats,
              updatedAt: new Date().toISOString(),
              syncedAt: Date.now(),
            });
          }
        } else if (statsRes.networkError) {
          setShowingCached(true);
        }
        if (txRes.success) {
          const transactions = (txRes.data || []).map((transaction: any) => ({
            ...transaction,
            userId: transaction.userId || user?.id,
          }));
          setRecentTransactions(transactions);
          await offlineDb.transactions.bulkPut(transactions);
        }
      } catch {
        setShowingCached(true);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [user, router]);

  const ov = stats?.overview || {};
  const statsCards = [
    {
      title: "Total Book Titles",
      value: ov.totalBooks ?? "—",
      icon: Library,
      accent: "bg-blue-500/15 text-blue-400",
      href: "/books",
    },
    {
      title: "Total Physical Book Copies Available",
      value: ov.availablePhysicalCopies ?? "—",
      icon: Library,
      accent: "bg-cyan-500/15 text-cyan-400",
      href: "/books",
    },
    {
      title: "Total Members",
      value: ov.totalUsers ?? "—",
      icon: Users,
      accent: "bg-violet-500/15 text-violet-400",
      href: "/members",
    },
    { title: "Books Borrowed", value: ov.activeBorrows ?? "—", icon: BookMarked, accent: "bg-emerald-500/15 text-emerald-400", href: "/requests" },
    { title: "Overdue Books", value: ov.overdueBooks ?? "—", icon: AlertTriangle, accent: "bg-red-500/15 text-red-400", href: "/requests" },
  ];

  const formatDate = (d?: string) =>
    d ? new Date(d).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" }) : "—";

  return (
    <ProtectedRoute roles={["LIBRARIAN"]}>
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex">
        <Sidebar />

        {/* ── Main Content ────────────────────────── */}
        <div className="flex-1 min-w-0">
          <div className="max-w-7xl mx-auto px-6 lg:px-8 py-8 pb-[calc(7rem+min(env(safe-area-inset-bottom),2rem))] lg:pb-8">
            {/* Header */}
            <div className="flex items-center justify-between gap-4 mb-8">
              <div>
                <h1 className="text-2xl font-bold text-white">Library Dashboard</h1>
                <p className="text-sm text-zinc-400 mt-1">Welcome back! Here&apos;s your library overview.</p>
                {inventoryMetricError && (
                  <p role="status" className="mt-2 text-xs text-amber-300">{inventoryMetricError}</p>
                )}
                {showingCached && (
                  <p className="mt-2 text-xs text-amber-300">Showing last synchronized dashboard data — not live analytics.</p>
                )}
              </div>
              <HeaderUserActions />
            </div>

            {/* Stats */}
            <div className="mobile-stats-grid mb-8 grid grid-cols-2 gap-4 sm:grid-cols-2 xl:grid-cols-5">
              {loading
                ? Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-24 rounded-2xl bg-zinc-900 animate-pulse sm:h-32" />
                ))
                : statsCards.map((card, index) => (
                  <StatCard key={index} {...card} />
                ))}
            </div>

            <div className="mobile-dashboard-promo mb-8 flex items-center justify-between rounded-2xl border border-blue-500/20 bg-blue-500/10 p-5">
              <div>
                <h2 className="font-semibold text-white">Detailed library analytics</h2>
                <p className="mt-1 text-sm text-zinc-400">Explore trends, fines, requests, inventory, and borrowing comparisons.</p>
              </div>
              <Link href="/analytics" className="shrink-0 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700">View full analytics</Link>
            </div>

            {/* Recent Borrow Activity */}
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 overflow-hidden">
              <div className="px-6 py-5 border-b border-zinc-800 flex items-center justify-between">
                <h2 className="text-base font-semibold text-white">Recent Borrow Activity</h2>
                <Link href="/requests" className="text-sm text-blue-400 hover:text-blue-300 transition-colors">
                  View all
                </Link>
              </div>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-zinc-900 text-left text-xs uppercase tracking-wide text-zinc-500">
                      <th className="px-6 py-3 font-medium">Book</th>
                      <th className="px-6 py-3 font-medium">Member</th>
                      <th className="px-6 py-3 font-medium">Borrow Date</th>
                      <th className="px-6 py-3 font-medium">Due Date</th>
                      <th className="px-6 py-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentTransactions.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-6 py-10 text-center text-zinc-500">
                          No recent activity
                        </td>
                      </tr>
                    ) : (
                      recentTransactions.map((tx: any) => (
                        <tr key={tx.id} className="border-t border-zinc-800/60 hover:bg-zinc-800/40 transition-colors">
                          <td className="px-6 py-4">
                            <p className="text-zinc-100 font-medium">{tx.book?.title || "Unknown Book"}</p>
                            <p className="text-xs text-zinc-500">{tx.book?.author || ""}</p>
                          </td>
                          <td className="px-6 py-4 text-zinc-300">
                            {tx.user?.firstName} {tx.user?.lastName}
                          </td>
                          <td className="px-6 py-4 text-zinc-400">{formatDate(tx.borrowDate)}</td>
                          <td className="px-6 py-4 text-zinc-400">{formatDate(tx.dueDate)}</td>
                          <td className="px-6 py-4">
                            <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${statusBadge[tx.status] || "bg-zinc-500/15 text-zinc-400 ring-zinc-500/30"}`}>
                              {statusLabel[tx.status] || tx.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <ResponsiveTable mobile={
                recentTransactions.length === 0 ? (
                  <div className="rounded-2xl border border-zinc-800 bg-zinc-900/80 px-4 py-10 text-center text-zinc-500">No recent activity</div>
                ) : recentTransactions.map((tx: any) => (
                  <BorrowHistoryCard key={tx.id} transaction={tx} formatDate={formatDate} statusBadge={statusBadge} statusLabel={statusLabel} contextLabel="Member" contextValue={`${tx.user?.firstName || ""} ${tx.user?.lastName || ""}`.trim() || "Unknown member"} />
                ))
              } />
            </div>
          </div>
        </div>
      </div>
    </ProtectedRoute>
  );
}

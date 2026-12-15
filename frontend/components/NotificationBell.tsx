"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, BellOff } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import api from "@/lib/api";
import { offlineDb } from "@/lib/offline-db";

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message?: string;
  isRead: boolean;
  link?: string;
  createdAt: string;
}

const POLL_INTERVAL_MS = 60_000;

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  const now = Date.now();
  const diffMs = now - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);

  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;

  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;

  return date.toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function NotificationBell() {
  const { user } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [showingCached, setShowingCached] = useState(false);
  const [actionError, setActionError] = useState("");
  const dropdownRef = useRef<HTMLDivElement>(null);

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const cached = await offlineDb.notifications.where("userId").equals(user.id).sortBy("createdAt");
      const visibleCached = cached.filter((notification) => {
        const isSystemNotification = notification.isSystem === true || notification.type === "FAQ_PUBLISHED";
        return isSystemNotification
          ? user.systemNotificationsEnabled !== false
          : user.notificationsEnabled !== false;
      });
      const recentCached = visibleCached.slice(-20).reverse();
      setNotifications(recentCached as unknown as NotificationItem[]);
      setUnreadCount(visibleCached.filter((notification) => !notification.isRead).length);
      if (!navigator.onLine) {
        setShowingCached(true);
        return;
      }
      const listRes = await api.getNotifications({ limit: "20" });
      if (listRes.success && listRes.data) {
        const payload = listRes.data as {
          notifications?: NotificationItem[];
          unreadCount?: number;
        };
        const nextNotifications = payload.notifications || [];
        setNotifications(nextNotifications);
        await offlineDb.notifications.bulkPut(nextNotifications.map((notification) => ({
          ...notification,
          userId: user.id,
        })));
        if (typeof payload.unreadCount === "number") {
          setUnreadCount(payload.unreadCount);
        }
        const unreadRes = await api.getUnreadCount();
        if (unreadRes.success && typeof unreadRes.data?.unreadCount === "number") {
          setUnreadCount(unreadRes.data.unreadCount);
        }
        setShowingCached(false);
      } else if (listRes.networkError && recentCached.length) {
        setShowingCached(true);
      }
    } catch {
      // Silent — don't break the UI if polling fails
    }
  }, [user]);

  // Initial load + polling
  useEffect(() => {
    const initialLoad = window.setTimeout(() => {
      if (document.visibilityState === "visible") void loadNotifications();
    }, 0);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadNotifications();
    }, POLL_INTERVAL_MS);
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") void loadNotifications();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [loadNotifications]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleOpen = async () => {
    const nextOpen = !open;
    setOpen(nextOpen);

    if (nextOpen) {
      setLoading(true);
      await loadNotifications();
      // Mark all as read once the panel is opened
      try {
        if (user) {
          const response = await api.markAllNotificationsRead();
          if (response.success) {
            setUnreadCount(0);
            setNotifications((prev) => prev.map((notification) => ({ ...notification, isRead: true })));
            const cacheUpdated = await updateCachedReadState();
            setActionError(cacheUpdated
              ? ""
              : "Notifications were marked read, but the offline cache could not be updated.");
          } else {
            setActionError(response.error || "Unable to mark notifications as read.");
          }
        }
      } catch {
        setActionError("Unable to mark notifications as read.");
      }
      setLoading(false);
    }
  };

  const handleClickNotification = async (n: NotificationItem) => {
    // Optionally mark this notification as read when clicked
    if (!n.isRead) {
      try {
        if (user) {
          const response = await api.markNotificationRead(n.id);
          if (response.success) {
            setNotifications((prev) =>
              prev.map((item) => (item.id === n.id ? { ...item, isRead: true } : item))
            );
            setUnreadCount((count) => Math.max(0, count - 1));
            const cacheUpdated = await updateCachedReadState(n.id);
            setActionError(cacheUpdated
              ? ""
              : "Notification was marked read, but the offline cache could not be updated.");
          } else {
            setActionError(response.error || "Unable to mark notification as read.");
          }
        }
      } catch {
        setActionError("Unable to mark notification as read.");
      }
    }

    setOpen(false);

    router.push(n.link || "/requests");
  };

  const hasUnread = unreadCount > 0;

  const updateCachedReadState = async (notificationId?: string) => {
    if (!user) return false;
    try {
      if (notificationId) {
        const cachedNotification = await offlineDb.notifications.get(notificationId);
        if (cachedNotification?.userId === user.id) {
          await offlineDb.notifications.update(notificationId, { isRead: true });
        }
        return true;
      }
      await offlineDb.notifications
        .where("userId")
        .equals(user.id)
        .modify({ isRead: true });
      return true;
    } catch {
      return false;
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Bell button */}
      <button
        onClick={handleOpen}
        type="button"
        aria-label="Notifications"
        className={`relative h-11 w-11 rounded-xl border border-zinc-800 bg-zinc-900 flex items-center justify-center text-zinc-400 hover:text-white hover:border-zinc-700 transition-colors ${
          open ? "text-white border-zinc-700" : ""
        }`}
      >
        <Bell className="w-5 h-5" />

        {/* Red badge with unread count */}
        {hasUnread && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-zinc-950 shadow-lg shadow-red-500/40">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown panel */}
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="fixed inset-x-2 top-16 z-40 mt-0 max-h-[calc(100dvh-5rem)] rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl shadow-black/50 overflow-hidden sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96 sm:max-h-none">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-white">Notifications</h3>
                {showingCached && <span className="text-[10px] text-amber-300">Cached</span>}
                {hasUnread && (
                  <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium bg-red-500/15 text-red-400 ring-1 ring-red-500/30">
                    {unreadCount} new
                  </span>
                )}
              </div>
              <button
                onClick={async () => {
                  try {
                    if (user) {
                      const response = await api.markAllNotificationsRead();
                      if (response.success) {
                        setUnreadCount(0);
                        setNotifications((previous) => previous.map((notification) => ({
                          ...notification,
                          isRead: true,
                        })));
                        const cacheUpdated = await updateCachedReadState();
                        setActionError(cacheUpdated
                          ? ""
                          : "Notifications were marked read, but the offline cache could not be updated.");
                      } else {
                        setActionError(response.error || "Unable to mark notifications as read.");
                      }
                    }
                  } catch {
                    setActionError("Unable to mark notifications as read.");
                  }
                }}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-white transition-colors"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            </div>
            {actionError && <p className="px-4 py-2 text-xs text-red-400">{actionError}</p>}

            {/* Notification list */}
            <div className="max-h-[calc(100dvh-11rem)] overflow-y-auto sm:max-h-96">
              {loading ? (
                <div className="space-y-2 p-4">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="h-16 rounded-xl bg-zinc-800 animate-pulse" />
                  ))}
                </div>
              ) : notifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center px-4">
                  <BellOff className="w-8 h-8 text-zinc-600 mb-3" />
                  <p className="text-sm text-zinc-400 font-medium">No notifications yet</p>
                  <p className="text-xs text-zinc-600 mt-1">Updates will appear here</p>
                </div>
              ) : (
                <ul className="divide-y divide-zinc-800/60">
                  {notifications.map((n) => (
                    <li
                      key={n.id}
                      onClick={() => handleClickNotification(n)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleClickNotification(n);
                        }
                      }}
                      className={`flex items-start gap-3 px-4 py-3.5 transition-colors cursor-pointer ${
                        n.isRead
                          ? "bg-zinc-900/40"
                          : "bg-blue-600/[0.07] hover:bg-blue-600/[0.12]"
                      }`}
                    >
                      {/* Icon */}
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          n.isRead
                            ? "bg-zinc-800 text-zinc-500"
                            : "bg-blue-600/20 text-blue-400"
                        }`}
                      >
                        <Bell className="w-4 h-4" />
                      </div>

                      {/* Content */}
                      <div className="flex-1 min-w-0">
                        <p
                          className={`text-sm leading-snug ${
                            n.isRead ? "text-zinc-400" : "text-zinc-100 font-medium"
                          }`}
                        >
                          {n.message || n.title}
                        </p>
                        <p className="text-[11px] text-zinc-500 mt-1">
                          {formatTimestamp(n.createdAt)}
                          {!n.isRead && (
                            <span className="ml-2 inline-block w-1.5 h-1.5 rounded-full bg-blue-400 align-middle" />
                          )}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Footer */}
            <div className="px-4 py-2.5 border-t border-zinc-800 bg-zinc-900/80">
              <button
                onClick={() => {
                  setOpen(false);
                  router.push("/requests");
                }}
                className="w-full text-center text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors"
              >
                View all activity
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

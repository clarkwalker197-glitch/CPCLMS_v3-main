"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { ModalLayer } from "@/components/ModalLayer";

const dashboardPathForRole = (role?: string) =>
  role === "LIBRARIAN" ? "/dashboard" : "/student/dashboard";

export function KeyboardShortcuts() {
  const { isAuthenticated, user } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [helpOpen, setHelpOpen] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const shouldFocusCatalogSearch = useRef(false);

  useEffect(() => {
    if (!shouldFocusCatalogSearch.current || pathname !== "/books") return;

    const timeout = window.setTimeout(() => {
      const searchInput = Array.from(
        document.querySelectorAll<HTMLInputElement>(
          'input[placeholder*="search" i]',
        ),
      ).find((input) => input.getClientRects().length > 0 && !input.disabled);

      searchInput?.focus();
      shouldFocusCatalogSearch.current = false;
    }, 0);

    return () => window.clearTimeout(timeout);
  }, [pathname]);

  useEffect(() => {
    if (!helpOpen) return;

    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    closeButtonRef.current?.focus();

    return () => previousFocus?.focus();
  }, [helpOpen]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!isAuthenticated) return;

      if (helpOpen) {
        if (event.key === "Escape") {
          event.preventDefault();
          setHelpOpen(false);
        }
        return;
      }

      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.closest(
            'input, textarea, select, [role="textbox"], [role="dialog"], [role="alertdialog"]',
          ))
      ) {
        return;
      }

      const isSearchShortcut =
        (event.key === "/" &&
          !event.altKey &&
          !event.ctrlKey &&
          !event.metaKey) ||
        ((event.ctrlKey || event.metaKey) &&
          !event.altKey &&
          event.key.toLowerCase() === "k");

      if (isSearchShortcut) {
        event.preventDefault();
        const searchInput = Array.from(
          document.querySelectorAll<HTMLInputElement>(
            'input[placeholder*="search" i]',
          ),
        ).find((input) => input.getClientRects().length > 0 && !input.disabled);

        if (searchInput) {
          searchInput.focus();
        } else {
          shouldFocusCatalogSearch.current = true;
          router.push("/books");
        }
        return;
      }

      if (event.key === "?" && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        setHelpOpen(true);
        return;
      }

      if (
        event.altKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.shiftKey
      ) {
        const destinationByKey: Record<string, string> = {
          "1": dashboardPathForRole(user?.role),
          "2": "/books",
          "3": "/requests",
          "4": "/ebooks",
        };
        const destination = destinationByKey[event.key];

        if (destination) {
          event.preventDefault();
          router.push(destination);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [helpOpen, isAuthenticated, router, user?.role]);

  if (!helpOpen) return null;

  return (
    <ModalLayer>
      <div
        className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 p-4"
        onClick={() => setHelpOpen(false)}
      >
        <section
          aria-labelledby="keyboard-shortcuts-title"
          aria-modal="true"
          className="w-full max-w-md rounded-2xl border border-zinc-700 bg-zinc-900 p-6 text-white shadow-2xl"
          onClick={(event) => event.stopPropagation()}
          role="dialog"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2
                className="text-lg font-semibold"
                id="keyboard-shortcuts-title"
              >
                Keyboard shortcuts
              </h2>
              <p className="mt-1 text-sm text-zinc-400">
                Use these shortcuts anywhere in the library system.
              </p>
            </div>
            <button
              aria-label="Close keyboard shortcuts"
              className="rounded-lg px-2 py-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              onClick={() => setHelpOpen(false)}
              ref={closeButtonRef}
              type="button"
            >
              Esc
            </button>
          </div>

          <dl className="mt-6 space-y-3 text-sm">
            <ShortcutRow keys="/" description="Focus search or open the catalog" />
            <ShortcutRow keys="Ctrl / Cmd + K" description="Focus search" />
            <ShortcutRow keys="Alt + 1" description="Open your dashboard" />
            <ShortcutRow keys="Alt + 2" description="Open physical books" />
            <ShortcutRow keys="Alt + 3" description="Open requests" />
            <ShortcutRow keys="Alt + 4" description="Open e-books" />
            <ShortcutRow keys="?" description="Show this shortcut guide" />
          </dl>
        </section>
      </div>
    </ModalLayer>
  );
}

function ShortcutRow({
  keys,
  description,
}: {
  keys: string;
  description: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-zinc-300">{description}</dt>
      <dd>
        <kbd className="whitespace-nowrap rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1 font-mono text-xs text-zinc-200">
          {keys}
        </kbd>
      </dd>
    </div>
  );
}

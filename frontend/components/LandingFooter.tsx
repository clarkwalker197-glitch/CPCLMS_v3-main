import Image from "next/image";
import Link from "next/link";
import { ArrowUp } from "lucide-react";

export default function LandingFooter() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="border-t border-zinc-800 bg-zinc-950 text-zinc-700 dark:text-zinc-300">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-10 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr] lg:px-8">
        <div>
          <div className="flex items-center gap-3">
            <Image
              src="/CPClogo.png"
              alt="Cordova Public College logo"
              width={40}
              height={40}
              sizes="40px"
              quality={75}
            />
            <div>
              <p className="font-semibold text-zinc-900 dark:text-white">
                Cordova Public College
              </p>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">Library</p>
            </div>
          </div>
          <p className="mt-4 max-w-sm text-sm leading-6 text-zinc-600 dark:text-zinc-400">
            Supporting learning through access to physical and digital resources.
          </p>
        </div>

        <nav aria-label="Footer navigation">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">Explore</h2>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link className="hover:text-blue-700 dark:hover:text-blue-300" href="/books">Browse books</Link></li>
            <li><Link className="hover:text-blue-700 dark:hover:text-blue-300" href="/login">Sign in</Link></li>
            <li><Link className="hover:text-blue-700 dark:hover:text-blue-300" href="#how-to-borrow">How borrowing works</Link></li>
            <li><Link className="hover:text-blue-700 dark:hover:text-blue-300" href="#staff">Meet the team</Link></li>
          </ul>
        </nav>

        <div>
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">Library hours</h2>
          <p className="mt-3 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
            Monday-Friday<br />
            8:00 a.m.-5:00 p.m.
          </p>
        </div>
      </div>

      <div className="border-t border-zinc-800">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-5 text-center sm:flex-row sm:px-6 sm:text-left lg:px-8">
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            © {currentYear} Cordova Public College. All rights reserved.
          </p>
          <a
            href="#top"
            className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium text-blue-700 hover:bg-blue-500/10 dark:text-blue-300"
          >
            Back to top <ArrowUp aria-hidden="true" className="h-4 w-4" />
          </a>
        </div>
      </div>
    </footer>
  );
}

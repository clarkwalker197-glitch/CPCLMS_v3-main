import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/lib/auth-context";
import { ThemeProvider } from "@/components/theme-provider";
import { SWSelfHeal } from "@/components/SWSelfHeal";
import { OfflineBorrowRequestSync } from "@/components/OfflineBorrowRequestSync";
import { PolicyUpdateNotice } from "@/components/PolicyUpdateNotice";
import { ConfirmDialogProvider } from "@/components/ui/ConfirmModal";
import SiteFooter from "@/components/SiteFooter";
import { KeyboardShortcuts } from "@/components/KeyboardShortcuts";
import { ToastProvider } from "@/components/ToastProvider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const appName = "Cordova Public College Library System";
const appDescription =
  "A modern, library system for Cordova Public College. Manage books, borrow requests, reservations, and more.";

export const metadata: Metadata = {
  title: appName,
  applicationName: appName,
  description: appDescription,
  keywords: [
    "library",
    "management",
    "CPC",
    "Colegio de Porta Coeli",
    "books",
    "catalog",
  ],
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    title: "CPC Library",
    statusBarStyle: "default",
  },
  icons: {
    icon: "/icons/icon-192.png",
    shortcut: "/icons/icon-192.png",
    apple: "/apple-touch-icon.png",
  },
  other: {
    "apple-mobile-web-app-capable": "yes",
    "apple-mobile-web-app-status-bar-style": "default",
    "apple-mobile-web-app-title": "CPC Library",
  },
  openGraph: {
    title: appName,
    description: appDescription,
    type: "website",
    locale: "en_PH",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#051396",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
<html
      lang="en"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-zinc-950">
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          disableTransitionOnChange
        >
          <ConfirmDialogProvider>
            <ToastProvider>
              <AuthProvider>
                <KeyboardShortcuts />
                <SWSelfHeal />
                <OfflineBorrowRequestSync />
                <PolicyUpdateNotice />
                <main className="flex-1">{children}</main>
                <SiteFooter />
              </AuthProvider>
            </ToastProvider>
          </ConfirmDialogProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}

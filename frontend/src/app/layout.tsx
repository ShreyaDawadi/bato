import type { Metadata, Viewport } from "next";
// Fonts are self-hosted from npm (Fontsource): no request to Google at
// build time or in the browser, and they work offline in the PWA later.
import "@fontsource-variable/inter";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/noto-sans-devanagari";
import "./globals.css";
import { SiteHeader } from "@/components/layout/SiteHeader";

export const metadata: Metadata = {
  title: { default: "Bato — Your smarter way around Kathmandu", template: "%s · Bato" },
  description: "Find local bus journeys across Kathmandu, Lalitpur and Bhaktapur.",
  icons: { icon: "/icons/bato-mark.svg" },
};

export const viewport: Viewport = { themeColor: "#105C4B" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col font-sans">
        <a
          href="#content"
          className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-20 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-3 focus:text-primary"
        >
          Skip to content
        </a>
        <SiteHeader />
        <main id="content" className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
          {children}
        </main>
        <footer className="border-t border-border px-4 py-6 text-center text-sm text-muted">
          Bato is in development. Do not use it for real travel yet.
        </footer>
      </body>
    </html>
  );
}

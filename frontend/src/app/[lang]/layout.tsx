import type { Metadata, Viewport } from "next";
// Fonts are self-hosted from npm (Fontsource): no request to Google at
// build time or in the browser, and they work offline in the PWA later.
import "@fontsource-variable/inter";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/noto-sans-devanagari";
import "../globals.css";
import { lang } from "next/root-params";
import { notFound } from "next/navigation";
import { LanguageSwitch } from "@/components/layout/LanguageSwitch";
import { isLanguage, LANGUAGES } from "@/i18n/config";
import { Link, LanguageProvider } from "@/i18n/navigation";
import { SessionProvider } from "@/components/account/SessionProvider";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { OfflineNotice, RegisterServiceWorker } from "@/components/layout/Offline";
import { ThemeChoice, ThemeScript } from "@/components/layout/ThemeChoice";

export const metadata: Metadata = {
  title: { default: "Bato — Your smarter way around Kathmandu", template: "%s · Bato" },
  description: "Find local bus journeys across Kathmandu, Lalitpur and Bhaktapur.",
  openGraph: {
    siteName: "Bato",
    type: "website",
    locale: "en",
    // In public/: a file next to the pages would only belong to one language.
    images: [{ url: "/opengraph-image.png", width: 1200, height: 630, alt: "Bato: your smarter way around Kathmandu" }],
  },
  // On an iPhone, "Add to Home Screen" opens Bato in its own window.
  appleWebApp: { capable: true, title: "Bato", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#CDB8F2" },
    { media: "(prefers-color-scheme: dark)", color: "#57408A" },
  ],
};

/** Both languages are built ahead, like every other page. */
export async function generateStaticParams() {
  return LANGUAGES.map((language) => ({ lang: language }));
}

export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  const language = await lang();
  if (!isLanguage(language)) notFound();
  return (
    // The script may set data-theme before React starts, so the attribute can differ.
    <html lang={language} className="h-full antialiased" suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        <a
          href="#content"
          className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-20 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-3 focus:text-primary"
        >
          Skip to content
        </a>
        <LanguageProvider language={language}>
        <SessionProvider>
          <SiteHeader />
          <OfflineNotice />
          <RegisterServiceWorker />
          <main id="content" tabIndex={-1} className="outline-none mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
            {children}
          </main>
        </SessionProvider>
        <footer className="border-t border-border px-4 py-6 text-center text-sm text-muted">
          <p className="text-balance">Bato is in development. Do not use it for real travel yet.</p>
          <p className="mt-2 text-balance">
            Stops and routes include data ©{" "}
            <a
              href="https://www.openstreetmap.org/copyright"
              className="inline-flex min-h-11 items-center rounded underline hover:text-primary"
            >
              OpenStreetMap contributors
            </a>
          </p>
          {[
            { href: "/suggestions", label: "Suggest a correction" },
            { href: "/status", label: "System status" },
          ].map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              className="inline-flex min-h-11 items-center rounded px-3 underline hover:text-primary"
            >
              {label}
            </Link>
          ))}
          <div>
            <ThemeChoice />
          </div>
          <LanguageSwitch />
        </footer>
        </LanguageProvider>
      </body>
    </html>
  );
}

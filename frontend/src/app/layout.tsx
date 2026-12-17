import type { Metadata, Viewport } from "next";
// Fonts are self-hosted from npm (Fontsource): no request to Google at
// build time or in the browser, and they work offline in the PWA later.
import "@fontsource-variable/inter";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/noto-sans-devanagari";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Bato — Your smarter way around Kathmandu", template: "%s · Bato" },
  description: "Find local bus journeys across Kathmandu, Lalitpur and Bhaktapur.",
  icons: { icon: "/icons/bato-mark.svg" },
};

export const viewport: Viewport = { themeColor: "#105C4B" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}

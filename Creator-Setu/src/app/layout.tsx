import { withBase } from "@/lib/base-path";
import type { Metadata } from "next";
import localFont from "next/font/local";
import { RegisterServiceWorker } from "@/components/register-sw";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

// One typeface for the whole portal; headings and figures differ by weight only.
// Figtree is kept in the project (src/app/fonts/, SIL Open Font Licence in OFL.txt there) instead of being fetched
// from Google Fonts at build time: that fetch failed at random ("Cannot read properties of null (reading '1')" in
// Next's font loader) and stopped builds. It is the same file Google served: the latin subset, one variable font for
// weights 400 to 700, with the same variable name and display: swap.
const figtree = localFont({
  src: "./fonts/figtree-latin.woff2",
  weight: "400 700",
  style: "normal",
  variable: "--font-figtree",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Creator Setu", template: "%s | Creator Setu" },
  description: "Internal portal for finding, contacting and tracking creators.",
  robots: { index: false, follow: false },
  manifest: withBase("/manifest.webmanifest"),
  appleWebApp: { capable: true, title: "Creator Setu", statusBarStyle: "default" },
};

export const viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#171a21" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover" as const,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // data-theme is set by THEME_SCRIPT before the first paint (light unless the person chose otherwise),
  // so the server's HTML and the browser's legitimately differ on this one attribute.
  return (
    <html lang="en" className={figtree.variable} data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        {children}
        <RegisterServiceWorker />
      </body>
    </html>
  );
}

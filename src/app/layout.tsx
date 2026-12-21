import type { Metadata, Viewport } from "next";
import { Fraunces, Inter, Tiro_Devanagari_Hindi } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin"], axes: ["opsz", "SOFT"], display: "swap" });
const inter = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap" });
const tiro = Tiro_Devanagari_Hindi({ variable: "--font-tiro", weight: "400", subsets: ["devanagari"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "Kasauti — the touchstone for AI try-on", template: "%s · Kasauti" },
  description: "AI try-on can lie. Kasauti tests every product on a diverse, consenting panel and only lets the faithful ones go live. Built on Clothsy AI.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  openGraph: { title: "Kasauti — AI try-on can lie. We test it first.", description: "Try-on readiness and fairness certification for Indian occasion wear, built on Clothsy AI.", type: "website" },
};

export const viewport: Viewport = { themeColor: "#141312", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${fraunces.variable} ${inter.variable} ${tiro.variable} h-full antialiased`}>
      <body className="theme-paper min-h-full flex flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:bg-gold focus:px-3 focus:py-2 focus:text-ink">Skip to content</a>
        {children}
        <Toaster position="bottom-center" toastOptions={{ style: { borderRadius: 2, fontFamily: "var(--font-inter)" } }} />
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Thread & Co. — Bengaluru Custom Apparel & Automated Operations Hub",
  description:
    "Made-to-order corporate bulk apparel (25+ pcs) and individual bespoke tailoring in Bengaluru, powered by a centralized qualification funnel, 8am–9pm quiet-hours guard, and Conversation AI.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#f8f5f0] text-[#181512] antialiased">
        <header className="sticky top-0 z-40 border-b border-[#e4dcd0] bg-[#f8f5f0]/95 backdrop-blur">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
            <Link href="/" className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#9a4b26] text-sm font-bold text-white shadow-xs">
                T&amp;C
              </span>
              <div>
                <span className="block text-base font-bold tracking-tight text-[#181512]">Thread &amp; Co.</span>
                <span className="block text-[11px] font-medium text-[#6b6257]">
                  Bengaluru Workshop · 9 Tailors · Mon–Sat 10am–7pm
                </span>
              </div>
            </Link>

            <nav className="flex items-center gap-2">
              <Link
                href="/"
                className="rounded-lg px-3.5 py-2 text-sm font-semibold text-[#443d35] transition hover:bg-[#ece4d8]"
              >
                Smart Funnel
              </Link>
              <Link
                href="/crm"
                className="rounded-lg bg-[#181512] px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-[#322c26]"
              >
                Central Operations Hub →
              </Link>
            </nav>
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}

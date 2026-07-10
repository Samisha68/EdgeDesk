import type { Metadata } from "next";
import Link from "next/link";
import { Fraunces } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";
import { WalletButton } from "@/components/WalletButton";

// Editorial serif for display headings (benji-derived), with system-serif fallback.
const display = Fraunces({
  subsets: ["latin"],
  weight: ["400", "500", "600", "900"],
  style: ["normal", "italic"],
  variable: "--font-display",
  display: "swap",
});

export const metadata: Metadata = {
  title: "EdgeDesk — verifiable football trading terminal",
  description:
    "Live football signals, timestamped and settled on Solana. Every call is independently verifiable.",
};

function TopBar() {
  return (
    <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[var(--border)] bg-[var(--bg)]/90 px-4 py-2 backdrop-blur">
      <div className="flex items-center gap-6">
        <Link href="/" className="mono text-sm font-bold tracking-tight">
          <span className="text-[var(--accent)]">EDGE</span>DESK
        </Link>
        <nav className="hidden gap-4 text-[13px] text-[var(--muted)] sm:flex">
          <Link href="/terminal" className="hover:text-[var(--text)]">Terminal</Link>
          <Link href="/agent" className="hover:text-[var(--text)]">Agent</Link>
          <Link href="/proof" className="hover:text-[var(--text)]">Proof</Link>
          <Link href="/leaderboard" className="hover:text-[var(--text)]">Leaderboard</Link>
        </nav>
      </div>
      <div className="flex items-center gap-3">
        <span className="pill mono text-[var(--muted)]" title="Solana network">
          <span className="h-2 w-2 rounded-full" style={{ background: "var(--up)" }} />
          devnet
        </span>
        <WalletButton />
      </div>
    </header>
  );
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={display.variable}>
      <body>
        <Providers>
          <TopBar />
          <main>{children}</main>
        </Providers>
      </body>
    </html>
  );
}

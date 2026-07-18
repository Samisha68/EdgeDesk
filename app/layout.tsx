import type { Metadata } from "next";
import Link from "next/link";
import { Fraunces, Instrument_Sans } from "next/font/google";
import { Bot, ChartNoAxesColumnIncreasing, CircleCheck, Trophy } from "lucide-react";
import "./globals.css";
import { Providers } from "./providers";
import { WalletButton } from "@/components/WalletButton";

const display = Fraunces({
  subsets: ["latin"],
  weight: ["500", "600", "700", "900"],
  variable: "--font-display",
  display: "swap",
});

const sans = Instrument_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "EdgeDesk | World Cup friend challenges",
  description: "Make hidden World Cup predictions with friends and build a record verified by TxLINE on Solana.",
};

const nav = [
  { href: "/terminal", label: "Matches", icon: Trophy },
  { href: "/leaderboard", label: "Rankings", icon: ChartNoAxesColumnIncreasing },
  { href: "/proof", label: "Verify", icon: CircleCheck },
  { href: "/agent", label: "Agent", icon: Bot },
];

function AppHeader() {
  return <>
    <header className="app-header">
      <div className="app-header__inner">
        <Link href="/terminal" className="wordmark" aria-label="EdgeDesk matches">
          <span className="wordmark__mark">E</span><span>EdgeDesk</span>
        </Link>
        <nav className="desktop-nav" aria-label="Primary navigation">
          {nav.map(({ href, label }) => <Link key={href} href={href}>{label}</Link>)}
        </nav>
        <div className="header-actions">
          <span className="network-state"><span />Devnet</span>
          <WalletButton />
        </div>
      </div>
    </header>
    <nav className="mobile-nav" aria-label="Mobile navigation">
      {nav.slice(0, 3).map(({ href, label, icon: Icon }) => <Link key={href} href={href}><Icon size={19} strokeWidth={2} /><span>{label}</span></Link>)}
    </nav>
  </>;
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={`${display.variable} ${sans.variable}`}>
    <body><Providers><AppHeader /><main>{children}</main></Providers></body>
  </html>;
}

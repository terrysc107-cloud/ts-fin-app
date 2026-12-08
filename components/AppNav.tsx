import Link from "next/link";
import { ChartNoAxesCombined, Gauge, Home, Menu, ReceiptText, WalletCards } from "lucide-react";

const LINKS: [string, string][] = [
  ["/", "Home"],
  ["/business", "Businesses"],
  ["/transactions", "Spending"],
  ["/reports", "Reports"],
  ["/assets", "Assets"],
  ["/rent", "Rent"],
  ["/budget", "Budget"],
];

/** Desktop pills plus a four-choice, thumb-friendly mobile bar. */
export function AppNav({ current }: { current: string }) {
  const moreActive = ["/business", "/reports", "/assets", "/rent"].includes(current);
  return (
    <>
      <nav
        className="sticky top-0 z-10 -mx-4 mb-4 mt-4 hidden gap-2 overflow-x-auto px-4 py-3 text-sm backdrop-blur [scrollbar-width:none] md:flex"
        style={{ background: "color-mix(in srgb, var(--m-bg) 85%, transparent)" }}
        aria-label="Sections"
      >
        {LINKS.map(([href, label]) => {
          const active = href === current;
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className="money-card inline-flex min-h-11 shrink-0 items-center rounded-full px-4 font-medium active:scale-[0.98]"
              style={active ? { background: "var(--m-ink)", color: "var(--m-card)" } : undefined}
            >
              {label}
            </Link>
          );
        })}
      </nav>

      <nav className="money-bottom-nav md:hidden" aria-label="Primary navigation">
        <Link href="/" aria-current={current === "/" ? "page" : undefined} className="money-bottom-link">
          <Home size={20} /><span>Home</span>
        </Link>
        <Link href="/transactions" aria-current={current === "/transactions" ? "page" : undefined} className="money-bottom-link">
          <ReceiptText size={20} /><span>Spending</span>
        </Link>
        <Link href="/budget" aria-current={current === "/budget" ? "page" : undefined} className="money-bottom-link">
          <Gauge size={20} /><span>Budget</span>
        </Link>
        <details className="money-more relative">
          <summary className="money-bottom-link list-none" aria-current={moreActive ? "page" : undefined}>
            <Menu size={20} /><span>More</span>
          </summary>
          <div className="absolute bottom-[calc(100%+0.75rem)] right-2 w-48 rounded-2xl border border-[var(--m-line)] bg-[var(--m-card)] p-2 shadow-2xl">
            <Link href="/business" className="money-more-link"><ChartNoAxesCombined size={17} />Businesses</Link>
            <Link href="/reports" className="money-more-link"><ReceiptText size={17} />Reports</Link>
            <Link href="/assets" className="money-more-link"><WalletCards size={17} />Assets</Link>
            <Link href="/rent" className="money-more-link"><Home size={17} />Rent</Link>
          </div>
        </details>
      </nav>
    </>
  );
}

import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { ListOrdered, MapPin, User, Wallet } from "@/components/icons";
import { SlidingMarker } from "@/components/motion/SlidingMarker";
import { cn } from "@/lib/utils";

export type AccountSection = "orders" | "profile" | "addresses" | "coupons";

const SECTIONS = [
  { id: "profile", label: "Profile", icon: User, to: "/account", search: { tab: "profile" } },
  { id: "orders", label: "Orders", icon: ListOrdered, to: "/orders", search: { tab: "history" } },
  { id: "addresses", label: "Addresses", icon: MapPin, to: "/account", search: { tab: "addresses" } },
  { id: "coupons", label: "Wallet", icon: Wallet, to: "/account", search: { tab: "coupons" } },
] as const;

interface AccountShellProps {
  active: AccountSection;
  title: string;
  intro?: string;
  /** A link at the top right, beside the title. */
  aside?: ReactNode;
  children: ReactNode;
}

/** The same menu around every account page: tabs on phones, a side list on larger screens. */
export function AccountShell({ active, title, intro, aside, children }: AccountShellProps) {
  const spot = SECTIONS.findIndex(({ id }) => id === active);
  return (
    <div className="mx-auto max-w-6xl px-4 pb-24 pt-4 text-foreground sm:px-6 lg:px-8 lg:pt-10">
      <nav aria-label="Your account" className="sticky top-[var(--header-height)] z-30 -mx-4 grid grid-cols-4 border-b border-foreground/10 bg-background/95 backdrop-blur sm:-mx-6 lg:hidden">
        {SECTIONS.map(({ id, label, icon: Icon, to, search }) => (
          <Link
            key={id}
            to={to}
            search={search as never}
            aria-current={active === id ? "page" : undefined}
            className={cn("relative flex min-h-14 flex-col items-center justify-center gap-1 text-xs", active === id ? "font-bold text-accent" : "text-muted-foreground")}
          >
            <Icon className="h-5 w-5" />
            {label}
                      </Link>
        ))}
        <SlidingMarker id="account-tabs" axis="x" index={spot} count={SECTIONS.length}>
          <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-accent" />
        </SlidingMarker>
      </nav>
      <div className="mt-6 lg:mt-0 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-12">
        <nav aria-label="Your account" className="hidden lg:block">
          <div className="sticky top-[calc(var(--header-height)+2rem)]">
            <SlidingMarker id="account-list" axis="y" index={spot} count={SECTIONS.length}>
              <span className="absolute inset-x-0 inset-y-0.5 rounded-xl bg-accent/15" />
            </SlidingMarker>
            <ul className="grid auto-rows-fr">
            {SECTIONS.map(({ id, label, icon: Icon, to, search }) => (
              <li key={id} className="relative py-0.5">
                <Link
                  to={to}
                  search={search as never}
                  aria-current={active === id ? "page" : undefined}
                  className={cn("flex min-h-11 items-center gap-3 rounded-xl px-4 text-sm transition-colors", active === id ? "font-bold text-accent" : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground")}
                >
                  <Icon className="h-5 w-5" />
                  {label}
                </Link>
              </li>
            ))}
          </ul>
          </div>
        </nav>
        <main className="min-w-0 space-y-6">
          <header className="flex items-center justify-between gap-4">
            <div>
              <h1 className="font-serif text-2xl font-bold sm:text-3xl">{title}</h1>
              {intro && <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted-foreground">{intro}</p>}
            </div>
            {aside}
          </header>
          <div key={title} className="motion-appear space-y-6">{children}</div>
        </main>
      </div>
    </div>
  );
}

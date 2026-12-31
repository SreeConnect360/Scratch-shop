import { Link, type LinkProps } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { usePortal } from "@/lib/portal-state";

interface LegalPageProps {
  title: string;
  intro: string;
  dateLine?: string;
  children: ReactNode;
}

export const HELP_PAGES: { label: string; to: LinkProps["to"] }[] = [
  { label: "About us", to: "/about" },
  { label: "Contact us", to: "/contact" },
  { label: "Shipping", to: "/shipping" },
  { label: "Returns and refunds", to: "/returns" },
  { label: "Terms of service", to: "/terms" },
  { label: "Privacy policy", to: "/privacy" },
];

export const POLICY_DATE = "Last updated: 31 December 2026";
const INLINE_LINK = "text-foreground underline underline-offset-4 transition-colors hover:text-accent";

/** Plain reading layout for the help and policy pages; colours come from the shop theme. */
export function LegalPage({ title, intro, dateLine, children }: LegalPageProps) {
  return (
    <div className="mx-auto grid w-full max-w-5xl gap-8 px-4 pb-16 pt-6 sm:px-6 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-14 lg:pt-14">
      <nav aria-label="Help pages" className="no-scrollbar -mx-4 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:sticky lg:top-28 lg:mx-0 lg:self-start lg:px-0">
        <ul className="flex gap-2 lg:flex-col lg:gap-0">
          {HELP_PAGES.map(({ label, to }) => (
            <li key={label} className="shrink-0">
              <Link
                to={to}
                className="flex min-h-11 items-center rounded-full border border-border-subtle px-4 text-sm text-muted-foreground transition-colors hover:text-foreground lg:rounded-xl lg:border-transparent"
                activeProps={{ className: "border-gold/60! bg-gold/10 text-accent!" }}
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <article className="min-w-0">
        <header className="border-b border-border-subtle pb-8">
          <h1 className="text-balance font-serif text-4xl text-foreground lg:text-5xl">{title}</h1>
          <p className="mt-4 max-w-prose text-pretty leading-relaxed text-muted-foreground">{intro}</p>
          {dateLine && <p className="mt-4 text-sm text-muted-foreground">{dateLine}</p>}
        </header>
        <div className="divide-y divide-border-subtle">{children}</div>
      </article>
    </div>
  );
}

/** `id` gives the section its own link, such as /privacy#delete-account. */
export function LegalSection({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="max-w-prose scroll-mt-28 space-y-4 py-8 leading-relaxed text-foreground/80 [&_li]:pl-1 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-5 [&_strong]:font-medium [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
      <h2 className="text-balance font-serif text-2xl text-foreground">{title}</h2>
      {children}
    </section>
  );
}

/** The address the owner saved under Contact details. */
export function EmailLink() {
  const { email } = usePortal().state.contact;
  return <a href={`mailto:${email}`} className={INLINE_LINK}>{email}</a>;
}
export const PageLink = ({ children, ...link }: LinkProps & { children: ReactNode }) => <Link {...link} className={INLINE_LINK}>{children}</Link>;
export const OrdersLink = () => <PageLink to="/account" search={{ tab: "orders" }}>My orders</PageLink>;

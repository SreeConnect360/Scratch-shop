import type { ReactNode } from "react";

interface LegalPageProps {
  title: string;
  intro: string;
  dateLine: string;
  children: ReactNode;
}

/** Plain reading layout for the policy pages; colours come from the shop theme. */
export function LegalPage({ title, intro, dateLine, children }: LegalPageProps) {
  return (
    <article className="mx-auto w-full max-w-3xl px-4 pb-16 pt-8 sm:px-6 lg:pt-14">
      <header className="border-b border-border-subtle pb-8">
        <h1 className="text-balance font-serif text-4xl text-foreground lg:text-5xl">{title}</h1>
        <p className="mt-4 text-pretty leading-relaxed text-muted-foreground">{intro}</p>
        <p className="mt-4 text-sm text-muted-foreground">{dateLine}</p>
      </header>
      <div className="divide-y divide-border-subtle">{children}</div>
    </article>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4 py-8 leading-relaxed text-foreground/80 [&_li]:pl-1 [&_strong]:font-medium [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
      <h2 className="text-balance font-serif text-2xl text-foreground">{title}</h2>
      {children}
    </section>
  );
}

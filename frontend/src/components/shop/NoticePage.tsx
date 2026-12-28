import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

interface NoticePageProps {
  label: string;
  title: string;
  children: ReactNode;
  /** Extra ways on, under the buttons. */
  links?: ReactNode;
}

const BUTTON = "inline-flex min-h-11 items-center justify-center border border-foreground/40 px-8 py-3 editorial-label transition-colors hover:bg-foreground hover:text-background";

/** Explains why there is nothing to show, and leads back to the shop. */
export function NoticePage({ label, title, children, links }: NoticePageProps) {
  return (
    <div className="flex items-center justify-center px-6 py-20">
      <div className="max-w-lg text-center">
        <p className="editorial-label text-accent">{label}</p>
        <h1 className="mt-6 font-serif text-4xl sm:text-6xl">{title}</h1>
        <p className="mt-5 text-sm leading-relaxed text-muted-foreground">{children}</p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Link to="/" className={BUTTON}>Go to homepage</Link>
          <Link to="/categories" className={BUTTON}>Browse the shop</Link>
        </div>
        {links && <p className="mt-8 text-sm text-muted-foreground">{links}</p>}
      </div>
    </div>
  );
}

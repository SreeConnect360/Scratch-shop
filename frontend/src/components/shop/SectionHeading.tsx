import { motion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";
import { FadeUp, ease } from "@/components/motion/Reveal";
import { ShopLink } from "./ShopLink";

type Props = {
  eyebrow?: string;
  title: string;
  action?: { label: string; href: string };
  aside?: ReactNode;
};

/** Section title whose gold rule draws itself in as the section arrives. */
export function SectionHeading({ eyebrow, title, action, aside }: Props) {
  return (
    <div className="relative pb-4">
      <FadeUp className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          {eyebrow && <p className="editorial-eyebrow text-accent">{eyebrow}</p>}
          <h2 className="mt-1 text-balance font-serif text-2xl leading-tight sm:text-3xl">{title}</h2>
        </div>
        {aside}
        {action && (
          <ShopLink
            href={action.href}
            className="group flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-semibold uppercase tracking-widest transition-colors hover:text-accent"
          >
            {action.label}
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </ShopLink>
        )}
      </FadeUp>
      <motion.span
        aria-hidden="true"
        initial={{ scaleX: 0 }}
        whileInView={{ scaleX: 1 }}
        viewport={{ once: true, margin: "-60px" }}
        transition={{ duration: 1.1, ease, delay: 0.15 }}
        className="absolute inset-x-0 bottom-0 h-px origin-left bg-gradient-to-r from-gold/60 via-gold/20 to-transparent"
      />
    </div>
  );
}

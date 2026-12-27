import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { ArrowLeft } from "@/components/icons";
import type { ReactNode } from "react";
import { easings, seconds } from "@/lib/motion";
import { BrandLogo } from "@/components/theme/ThemeToggle";
import { usePortal } from "@/lib/portal-state";

type Props = {
  title: string;
  intro?: string;
  back: { to: "/" | "/login"; label: string } | null;
  children: ReactNode;
};

/** Shared frame for sign in, register and password recovery: shop photo on one side, form on the other. */
export function AuthShell({ title, intro, back, children }: Props) {
  const { state } = usePortal();
  const photo = state.homepageLayout?.campaign?.image as string | undefined;

  return (
    <div className="mx-auto grid max-w-6xl items-stretch gap-8 px-4 py-8 sm:py-12 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
      <motion.div
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: seconds("grand"), ease: easings.settle }}
        className="relative hidden min-h-[600px] overflow-hidden rounded-[2rem] border border-white/10 bg-surface-2 lg:block"
      >
        {photo && <img src={photo} alt="" className="auth-photo absolute inset-0 h-full w-full object-cover" />}
        <span className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-black/10" />
        <span className="absolute inset-x-0 bottom-0 space-y-4 p-10 text-white">
          <BrandLogo className="h-11 w-auto" />
          <span className="block max-w-sm text-balance font-serif text-3xl leading-tight">
            Your pieces, your orders and your returns, kept in one place.
          </span>
        </span>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: seconds("slow"), ease: easings.settle }}
        className="mx-auto flex w-full max-w-md flex-col justify-center gap-6 py-2"
      >
        {back && (
          <Link
            to={back.to}
            className="group flex min-h-11 w-fit items-center gap-2 text-sm font-semibold text-muted-foreground transition-colors hover:text-accent"
          >
            <ArrowLeft className="h-4 w-4 transition-transform duration-300 group-hover:-translate-x-1" /> {back.label}
          </Link>
        )}
        <div className="space-y-2">
          <h1 className="font-serif text-4xl leading-tight">{title}</h1>
          {intro && <p className="text-sm leading-relaxed text-muted-foreground">{intro}</p>}
        </div>
        {children}
      </motion.div>
    </div>
  );
}

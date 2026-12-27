import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import type { ShopIcon } from "@/components/icons";
import { easings } from "@/lib/motion";
import { usePortal } from "@/lib/portal-state";

type Props = {
  icon: ShopIcon;
  title: string;
  text: string;
  /** What signing in gives them on this page. */
  benefits: string[];
};

const PHOTO_COUNT = 3;
const PHOTO_TILT = [-7, 0, 7];

/** Shown on members' pages while signed out. Signing in returns to the same page. */
export function SignInGate({ icon: Icon, title, text, benefits }: Props) {
  const { state } = usePortal();
  const photos = (state.products || []).filter((product) => product.image).slice(0, PHOTO_COUNT);

  return (
    <section className="mx-auto grid min-h-[70vh] max-w-5xl items-center gap-12 px-6 py-12 md:grid-cols-2">
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: easings.settle }}
        className="space-y-6"
      >
        <span className="flex h-14 w-14 items-center justify-center rounded-full border border-gold/30 bg-gold/10 text-gold">
          <Icon className="h-6 w-6" strokeWidth={1.6} />
        </span>
        <h1 className="text-balance font-serif text-3xl leading-tight sm:text-4xl">{title}</h1>
        <p className="max-w-md text-sm leading-relaxed text-muted-foreground">{text}</p>
        <ul className="space-y-2.5 text-sm">
          {benefits.map((benefit) => (
            <li key={benefit} className="flex items-start gap-3">
              <span aria-hidden="true" className="mt-2.5 h-px w-5 shrink-0 bg-gold" />
              {benefit}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link to="/login" className="gold-btn">
            Sign in
          </Link>
          <Link to="/register" className="outline-btn">
            Create account
          </Link>
        </div>
      </motion.div>

      <div aria-hidden="true" className="relative hidden h-[420px] items-center justify-center md:flex">
        <span className="absolute h-72 w-72 rounded-full bg-gold/10 blur-[90px]" />
        {photos.map((product, index) => (
          <motion.img
            key={product.id}
            src={product.image}
            alt=""
            initial={{ opacity: 0, y: 60, rotate: 0, x: 0 }}
            animate={{ opacity: 1, y: index === 1 ? -14 : 14, rotate: PHOTO_TILT[index], x: (index - 1) * 118 }}
            transition={{ duration: 0.9, ease: easings.settle, delay: 0.15 + index * 0.1 }}
            style={{ zIndex: index === 1 ? 2 : 1 }}
            className="absolute h-72 w-52 rounded-2xl border border-white/15 object-cover shadow-2xl"
          />
        ))}
      </div>
    </section>
  );
}

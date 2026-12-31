import { endAdminSession, getAdminToken, SESSION_ENDED_EVENT, signInAdmin } from "@/lib/auth-session";
import { Link, useRouterState } from "@tanstack/react-router";
import { useState, useEffect, useRef } from "react";
import { SlidingMarker } from "@/components/motion/SlidingMarker";
import { useEscape } from "@/hooks/use-escape";
import { easings, isThrownAway, presence, seconds, SHEET_ELASTIC, springs } from "@/lib/motion";
import { useInBrowser } from "@/hooks/use-in-browser";
import { AnimatePresence, motion } from "framer-motion";
import {
  LayoutGrid, Users, Menu, X, ShoppingBag, Truck,
  RefreshCw, Ticket, Star, Contact, Layers, CreditCard, Palette, Boxes, ArrowUpRight, Bell
} from "lucide-react";
import { ConfirmHost } from "@/components/shop/ConfirmHost";
import { confirmAction } from "@/lib/confirm";
import { BrandLogo, ThemeToggle } from "@/components/theme/ThemeToggle";
import { ShopAdminPortal } from "./ShopAdminPortal";

const SHOP_NAV = [
  { to: "/admin", search: undefined, label: "Overview", icon: LayoutGrid },
  { to: "/admin", search: { tab: "homepage" }, label: "Homepage", icon: Palette },
  { to: "/admin", search: { tab: "buckets" }, label: "Buckets", icon: Layers },
  { to: "/admin", search: { tab: "products" }, label: "Products", icon: ShoppingBag },
  { to: "/admin", search: { tab: "stock" }, label: "Stock", icon: Boxes },
  { to: "/admin", search: { tab: "orders" }, label: "Orders", icon: Truck },
  { to: "/admin", search: { tab: "returns" }, label: "Returns", icon: RefreshCw },
  { to: "/admin", search: { tab: "gateways" }, label: "Payments", icon: CreditCard },
  { to: "/admin", search: { tab: "customers" }, label: "Customers", icon: Users },
  { to: "/admin", search: { tab: "coupons" }, label: "Coupons", icon: Ticket },
  { to: "/admin", search: { tab: "notifications" }, label: "Notifications", icon: Bell },
  { to: "/admin", search: { tab: "reviews" }, label: "Reviews", icon: Star },
  { to: "/admin", search: { tab: "contact" }, label: "Contact details", icon: Contact },
] as const;

function NavList({ id, onClick }: { id: string; onClick?: () => void }) {
  const search: any = useRouterState({ select: (s) => s.location.search });

  const isOpenTab = (tab: string | undefined) => search.tab === tab || (!tab && search.tab === "overview");
  const spot = SHOP_NAV.findIndex((item) => isOpenTab(item.search?.tab));

  return (
    <div className="relative">
    {spot >= 0 && (
      <SlidingMarker id={id} axis="y" index={spot} count={SHOP_NAV.length}>
        <span className="absolute inset-y-0.5 left-2 right-2 rounded-lg bg-accent/10" />
        <span className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full bg-accent" />
      </SlidingMarker>
    )}
    <ul className="grid auto-rows-fr">
      {SHOP_NAV.map((item) => {
        const itemTab = item.search?.tab;
        const active = isOpenTab(itemTab);
        const Icon = item.icon;
        return (
          <li key={item.label}>
            <Link
              to={item.to}
              search={item.search as any}
              onClick={onClick}
              className="group relative flex items-center gap-3 min-h-11 pl-6 pr-4 text-sm text-foreground/65 hover:text-foreground transition-colors"
            >
              <Icon className={`w-3.5 h-3.5 ${active ? "text-accent" : "text-foreground/40"}`} />
              <span className={active ? "text-foreground" : ""} style={{ letterSpacing: "0.04em" }}>{item.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
    </div>
  );
}


export function AdminLayout() {
  // The session lives in the browser, so the first drawing cannot know about it yet.
  const isInBrowser = useInBrowser();
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  useEscape(open, () => setOpen(false));
  const search: any = useRouterState({ select: (s) => s.location.search });
  const activeTab = search.tab || "overview";
  const pageTitle = SHOP_NAV.find((item) => item.search?.tab === search.tab)?.label ?? "Overview";

  const handleSignOut = async () => {
    if (!(await confirmAction({ title: "Sign out of the admin?", text: "You need your password to come back.", confirm: "Sign out", cancel: "Stay" }))) return;
    endAdminSession();
    window.location.reload();
  };

  const [adminAuth, setAdminAuth] = useState(() => getAdminToken() !== null);
  useEffect(() => {
    const checkSession = () => setAdminAuth(getAdminToken() !== null);
    window.addEventListener(SESSION_ENDED_EVENT, checkSession);
    return () => window.removeEventListener(SESSION_ENDED_EVENT, checkSession);
  }, []);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsSigningIn(true);
    try {
      await signInAdmin(email.trim(), password);
      // Reload so every admin panel fetches its data with the new session.
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed. Please try again.");
      setIsSigningIn(false);
    }
  };

  if (!isInBrowser) return <div className="min-h-screen bg-background" />;

  if (!adminAuth) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6 relative overflow-hidden">
        {/* Abstract background graphics */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none opacity-20">
          <div className="absolute -top-1/4 -right-1/4 w-[600px] h-[600px] rounded-full bg-accent blur-[120px]" />
          <div className="absolute -bottom-1/4 -left-1/4 w-[600px] h-[600px] rounded-full bg-primary blur-[120px]" />
        </div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: seconds("slow"), ease: easings.settle }}
          className="w-full max-w-md bg-surface-2 border border-border-subtle p-8 rounded-2xl liquid-glass shadow-2xl relative z-10"
        >
          <div className="flex flex-col items-center text-center mb-8">
            <BrandLogo className="w-40 h-auto mb-4" />
            <div className="editorial-label text-accent font-medium tracking-widest text-xs uppercase">Store admin</div>
            <h2 className="font-serif text-3xl mt-3 text-foreground">Sign In</h2>
          </div>

          <form method="post" onSubmit={handleLogin} className="space-y-6">
            {error && (
              <div role="alert" className="motion-shake p-3.5 bg-destructive/10 border border-destructive/20 text-destructive text-sm rounded-lg">{error}</div>
            )}

            <div className="space-y-2">
              <label className="text-xs uppercase tracking-wider text-muted-foreground block font-medium">Email Address</label>
              <input 
                type="email" 
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="username"
                className="w-full px-4 py-3 bg-surface-3 border border-border-subtle rounded-lg focus:outline-none focus:border-accent text-sm transition-all"
                required
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs uppercase tracking-wider text-muted-foreground block font-medium">Password</label>
              <input 
                type="password" 
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-4 py-3 bg-surface-3 border border-border-subtle rounded-lg focus:outline-none focus:border-accent text-sm transition-all"
                required
              />
            </div>

            <button 
              type="submit"
              disabled={isSigningIn}
              className="w-full py-3.5 bg-accent hover:bg-accent/90 text-accent-foreground font-serif tracking-wider rounded-lg transition-all shadow-lg"
            >
              {isSigningIn ? "Signing in..." : "Sign in"}
            </button>
            <Link to="/forgot-password" className="block text-center text-xs text-muted-foreground hover:text-accent">
              First sign-in or forgot your password? Set a new one
            </Link>
          </form>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <ConfirmHost />
      <aside className="hidden lg:flex fixed inset-y-0 left-0 w-60 flex-col border-r border-border-subtle liquid-glass rounded-none z-40">
        <Link to="/admin" className="px-6 pt-8 pb-4 block">
          <BrandLogo className="w-32 h-auto" />
        </Link>

        <nav aria-label="Admin" className="flex-1 overflow-y-auto"><NavList id="admin-side" /></nav>
        <div className="flex items-center justify-between border-t border-border-subtle px-6 py-4">
          <button type="button" onClick={() => void handleSignOut()} className="min-h-10 cursor-pointer text-sm text-muted-foreground transition-colors hover:text-foreground">Sign out</button>
          <ThemeToggle />
        </div>
      </aside>

      {/* Mobile top */}
      <header className="lg:hidden sticky top-0 z-40 flex items-center justify-between border-b border-border-subtle bg-background/90 backdrop-blur px-5 py-3">
        <Link to="/admin" className="flex items-center gap-2"><BrandLogo className="h-6 w-auto" /><span className="editorial-label text-muted-foreground">Admin</span></Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button type="button" aria-label="Open menu" onClick={() => setOpen(true)} className="flex h-11 w-11 items-center justify-center"><Menu className="w-5 h-5" /></button>
        </div>
      </header>
      <AnimatePresence>
        {open && (
          <motion.div key="shade" {...presence.backdrop} onClick={() => setOpen(false)} className="lg:hidden fixed inset-0 z-50 bg-black/60" />
        )}
        {open && (
          <motion.div
            key="menu"
            ref={menu}
            role="dialog"
            aria-modal="true"
            aria-label="Admin menu"
            initial={{ x: "-100%" }}
            animate={{ x: 0 }}
            exit={{ x: "-100%", transition: { duration: seconds("base"), ease: easings.exit } }}
            transition={springs.smooth}
            drag="x"
            dragDirectionLock
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={{ left: 1, right: SHEET_ELASTIC }}
            onDragEnd={(_, { offset, velocity }) => {
              if (isThrownAway(-offset.x, -velocity.x, menu.current?.offsetWidth ?? 0)) setOpen(false);
            }}
            className="lg:hidden fixed inset-y-0 left-0 z-50 w-[min(86vw,20rem)] touch-pan-y overflow-y-auto bg-background shadow-2xl before:absolute before:inset-y-0 before:right-full before:w-16 before:bg-background"
          >
            <div className="flex items-center justify-between px-5 py-3 border-b border-border-subtle">
              <span className="font-serif">Admin</span>
              <button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="flex h-11 w-11 items-center justify-center"><X className="w-5 h-5" /></button>
            </div>
            <NavList id="admin-menu" onClick={() => setOpen(false)} />
            <button type="button" onClick={() => void handleSignOut()} className="mt-4 min-h-11 cursor-pointer px-6 text-sm text-muted-foreground">Sign out</button>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="lg:pl-60">
        <header className="flex flex-wrap items-center justify-between gap-3 px-5 pb-6 pt-8 lg:px-10">
          <h1 key={pageTitle} className="motion-appear font-serif text-3xl tracking-tight lg:text-4xl">{pageTitle}</h1>
          <a href="/" target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground">
            Open the shop <ArrowUpRight className="h-4 w-4" />
          </a>
        </header>

        <main className="px-5 pb-16 lg:px-10">
          <ShopAdminPortal tab={activeTab} show={search.show} />
        </main>
      </div>
    </div>
  );
}

export { AdminCard, AdminButton, StatusChip } from "./AdminCommon";

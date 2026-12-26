import { endAdminSession, getAdminToken, SESSION_ENDED_EVENT, signInAdmin } from "@/lib/auth-session";
import { Link, useRouterState } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  LayoutGrid, Users, Menu, X, Bell, ChevronDown, ShoppingBag, Truck,
  RefreshCw, Ticket, Star, Layers, CreditCard, Palette, Boxes
} from "lucide-react";
import { BrandLogo, ThemeToggle } from "@/components/theme/ThemeToggle";
import { ShopAdminPortal } from "./ShopAdminPortal";

const SHOP_NAV = [
  { to: "/admin", search: undefined, label: "Overview", icon: LayoutGrid },
  { to: "/admin", search: { tab: "homepage" }, label: "Homepage Layout", icon: Palette },
  { to: "/admin", search: { tab: "buckets" }, label: "Buckets Curation", icon: Layers },
  { to: "/admin", search: { tab: "products" }, label: "Products Catalog", icon: ShoppingBag },
  { to: "/admin", search: { tab: "stock" }, label: "Stock", icon: Boxes },
  { to: "/admin", search: { tab: "orders" }, label: "Orders Tracker", icon: Truck },
  { to: "/admin", search: { tab: "returns" }, label: "Returns & Refunds", icon: RefreshCw },
  { to: "/admin", search: { tab: "gateways" }, label: "Payment Gateway Monitor", icon: CreditCard },
  { to: "/admin", search: { tab: "customers" }, label: "Customers Directory", icon: Users },
  { to: "/admin", search: { tab: "coupons" }, label: "Coupons Manager", icon: Ticket },
  { to: "/admin", search: { tab: "reviews" }, label: "Reviews Moderator", icon: Star },
] as const;

function NavList({ onClick }: { onClick?: () => void }) {
  const search: any = useRouterState({ select: (s) => s.location.search });

  return (
    <ul className="flex flex-col gap-0.5">
      {SHOP_NAV.map((item) => {
        const itemTab = item.search?.tab;
        const active = search.tab === itemTab || (!itemTab && search.tab === "overview");
        const Icon = item.icon;
        return (
          <li key={item.label}>
            <Link
              to={item.to}
              search={item.search as any}
              onClick={onClick}
              className="group relative flex items-center gap-3 py-2.5 pl-6 pr-4 text-[13px] text-foreground/65 hover:text-foreground transition-colors"
            >
              <span className={`absolute left-0 top-1/2 -translate-y-1/2 h-4 w-px transition-all ${active ? "bg-accent" : "bg-transparent"}`} />
              <Icon className={`w-3.5 h-3.5 ${active ? "text-accent" : "text-foreground/40"}`} />
              <span className={active ? "text-foreground" : ""} style={{ letterSpacing: "0.04em" }}>{item.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function AdminLayout() {
  const [open, setOpen] = useState(false);
  const search: any = useRouterState({ select: (s) => s.location.search });
  const activeTab = search.tab || "overview";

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

  if (!adminAuth) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6 relative overflow-hidden">
        {/* Abstract background graphics */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none opacity-20">
          <div className="absolute -top-1/4 -right-1/4 w-[600px] h-[600px] rounded-full bg-accent blur-[120px] animate-pulse" />
          <div className="absolute -bottom-1/4 -left-1/4 w-[600px] h-[600px] rounded-full bg-primary blur-[120px] animate-pulse" />
        </div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="w-full max-w-md bg-surface-2 border border-border-subtle p-8 rounded-2xl liquid-glass shadow-2xl relative z-10"
        >
          <div className="flex flex-col items-center text-center mb-8">
            <BrandLogo className="w-40 h-auto mb-4" />
            <div className="editorial-label text-accent font-medium tracking-widest text-xs uppercase">Operations Studio</div>
            <h2 className="font-serif text-3xl mt-3 text-foreground">Sign In</h2>
          </div>

          <form onSubmit={handleLogin} className="space-y-6">
            {error && (
              <motion.div 
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                className="p-3.5 bg-destructive/10 border border-destructive/20 text-destructive text-sm rounded-lg"
              >
                {error}
              </motion.div>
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
              className="w-full py-3.5 bg-accent hover:bg-accent/90 text-accent-foreground font-serif tracking-wider rounded-lg transition-all shadow-lg shadow-accent/20"
            >
              {isSigningIn ? "Signing in..." : "Enter Studio"}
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
      <aside className="hidden lg:flex fixed inset-y-0 left-0 w-60 flex-col border-r border-border-subtle liquid-glass rounded-none z-40">
        <Link to="/admin" className="px-6 pt-8 pb-4 block">
          <BrandLogo className="w-32 h-auto" />
          <div className="editorial-label text-muted-foreground mt-2">Operations Studio</div>
        </Link>

        <div className="px-6 editorial-label text-muted-foreground/50 mb-3">Modules</div>
        <nav className="flex-1 overflow-y-auto"><NavList /></nav>
        <div className="px-6 py-5 border-t border-border-subtle">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-surface-3 flex items-center justify-center text-xs">LD</div>
              <div>
                <div className="text-xs">Léa Dubois</div>
                <div className="text-[10px] text-muted-foreground">Main Admin</div>
              </div>
            </div>
            <button 
              onClick={() => {
                endAdminSession();
                window.location.reload();
              }}
              className="text-[10px] uppercase tracking-wider text-muted-foreground hover:text-accent font-medium transition-all"
            >
              Exit
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile top */}
      <header className="lg:hidden sticky top-0 z-40 flex items-center justify-between border-b border-border-subtle bg-background/90 backdrop-blur px-5 py-3">
        <Link to="/admin" className="flex items-center gap-2"><BrandLogo className="h-6 w-auto" /><span className="editorial-label text-muted-foreground">Admin</span></Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button onClick={() => setOpen(true)} className="p-2"><Menu className="w-5 h-5" /></button>
        </div>
      </header>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="lg:hidden fixed inset-0 z-50 bg-background">
            <div className="flex items-center justify-between px-5 py-3 border-b border-border-subtle">
              <span className="font-serif">Admin</span>
              <button onClick={() => setOpen(false)} className="p-2"><X className="w-5 h-5" /></button>
            </div>
            <NavList onClick={() => setOpen(false)} />
          </motion.div>
        )}
      </AnimatePresence>

      <div className="lg:pl-60">
        {/* Top bar */}
        <div className="sticky top-0 z-30 hidden lg:flex items-center justify-between border-b border-border-subtle bg-background/85 backdrop-blur px-10 h-14">
          <span className="editorial-label text-foreground/80">Shop Admin</span>
          <div className="flex items-center gap-5">
            <ThemeToggle />
            <button className="relative text-foreground/70 hover:text-foreground"><Bell className="w-4 h-4" /><span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-accent" /></button>
            <div className="flex items-center gap-2 text-xs">
              <div className="w-7 h-7 rounded-full bg-surface-3 flex items-center justify-center text-[10px]">LD</div>
              <ChevronDown className="w-3 h-3 text-muted-foreground" />
            </div>
          </div>
        </div>

        <div className="px-6 lg:px-10 pt-10 pb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-border-subtle">
          <div>
            <div className="editorial-label text-accent mb-3 font-semibold uppercase tracking-widest text-[10px]">Luxury E-Commerce</div>
            <h1 className="font-serif text-3xl lg:text-4xl capitalize">Shop - {activeTab}</h1>
          </div>
        </div>

        <div className="px-6 lg:px-10 py-10">
          <ShopAdminPortal tab={activeTab} show={search.show} />
        </div>
      </div>
    </div>
  );
}

export { AdminCard, AdminButton, StatusChip } from "./AdminCommon";

import { isListed } from "@/lib/bag";
import { ImageGuard } from "@/components/shop/ImageGuard";
import { ImageWarmup } from "@/components/shop/ImageWarmup";
import { PageFade } from "@/components/motion/PageFade";
import { createFileRoute, Link, Outlet, useNavigate, useLocation } from "@tanstack/react-router";
import { useState, useEffect, useRef, useMemo } from "react";
import { NotificationBell } from "@/components/shop/NotificationBell";
import { HeaderIconLink } from "@/components/shop/HeaderIconLink";
import { rememberReturnPath } from "@/lib/return-path";
import { getSizeStock } from "@/lib/size-stock";
import { usePortal, useCartTotal, DEFAULT_HOMEPAGE_LAYOUT } from "@/lib/portal-state";
import { Search, Heart, ShoppingBag, Sun, Moon, User, X, Minus, Plus, LogOut, LogIn } from "@/components/icons";
import { BrandLogo } from "@/components/theme/ThemeToggle";
import { toast } from "sonner";
import AssistantLauncher from "@/components/ai-assistant/AssistantLauncher";
import { AnimatePresence, motion, useDragControls } from "framer-motion";
import { RollingNumber } from "@/components/motion/RollingNumber";
import { isThrownAway, presence, SHEET_ELASTIC, springs } from "@/lib/motion";
import { flyToBag, growFromPress } from "@/lib/motion-actions";
import SearchOverlay from "@/components/public/SearchOverlay";
import Particles from "@/components/public/Particles";
import BottomNav from "@/components/public/BottomNav";
import { MobileMenu } from "@/components/public/MobileMenu";
import { HELP_PAGES } from "@/components/shop/LegalPage";
import { PushInvite } from "@/components/shop/PushInvite";
import { ConfirmHost } from "@/components/shop/ConfirmHost";
import { phoneLink } from "@/lib/contact";
import { countCategories } from "@/lib/homepage-content";
import { QuickAddContext } from "@/lib/quick-add-context";
import { useEscape } from "@/hooks/use-escape";
import { useTheme } from "@/hooks/use-theme";
import { cn } from "@/lib/utils";

export function LiveCountdown({ endsAt, onComplete }: { endsAt: string; onComplete?: () => void }) {
  const [timeLeft, setTimeLeft] = useState<string>("");
  const onCompleteRef = useRef(onComplete);
  const hasCompleted = useRef(false);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    const calculateTime = () => {
      const target = new Date(endsAt).getTime();
      if (isNaN(target)) {
        setTimeLeft("");
        return;
      }
      const diff = target - Date.now();
      if (diff <= 0) {
        setTimeLeft("00H 00M 00S");
        if (!hasCompleted.current) {
          hasCompleted.current = true;
          onCompleteRef.current?.();
        }
        return;
      }

      const totalSecs = Math.floor(diff / 1000);
      const days = Math.floor(totalSecs / (3600 * 24));
      const hours = Math.floor((totalSecs % (3600 * 24)) / 3600);
      const minutes = Math.floor((totalSecs % 3600) / 60);
      const seconds = totalSecs % 60;

      const pad = (num: number) => String(num).padStart(2, "0");
      let formatted = "";
      if (days > 0) {
        formatted += `${days}D `;
      }
      formatted += `${pad(hours)}H ${pad(minutes)}M ${pad(seconds)}S`;
      setTimeLeft(formatted);
    };

    calculateTime();
    const interval = setInterval(calculateTime, 1000);
    return () => clearInterval(interval);
  }, [endsAt]);

  if (!timeLeft) return null;

  return <span className="ml-3 font-mono bg-black/20 px-2.5 py-0.5 rounded text-[9px]">{timeLeft}</span>;
}

export const Route = createFileRoute("/_shop")({
  component: ShopLayout,
});

function ShopLayout() {
  const { state, addToShopCart, signOut } = usePortal();
  const { contact } = state;

  const { shopCount } = useCartTotal();
  const navigate = useNavigate();
  const location = useLocation();
  const isHomepage = location.pathname === "/";
  const isProductPage = location.pathname.includes("/product/");

  const [quickAddProduct, setQuickAddProduct] = useState<any | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [showLogoutConfirmModal, setShowLogoutConfirmModal] = useState(false);
  useEscape(showLogoutConfirmModal, () => setShowLogoutConfirmModal(false));
  const { theme, toggleTheme } = useTheme();
  const [scrolled, setScrolled] = useState(false);
  const [showNavbar, setShowNavbar] = useState(true);

  useEffect(() => {
    let lastScrollY = window.scrollY;
    let ticking = false;

    const updateScrollState = () => {
      const currentScrollY = window.scrollY;
      const nextScrolled = currentScrollY > 24;
      setScrolled((prev) => (prev !== nextScrolled ? nextScrolled : prev));

      if (currentScrollY <= 10) {
        setShowNavbar((prev) => (!prev ? true : prev));
      } else {
        if (isProductPage) {
          if (currentScrollY > lastScrollY) {
            setShowNavbar((prev) => (prev ? false : prev));
          }
        } else {
          if (currentScrollY > lastScrollY) {
            setShowNavbar((prev) => (prev ? false : prev));
          } else {
            setShowNavbar((prev) => (!prev ? true : prev));
          }
        }
      }
      lastScrollY = currentScrollY;
      ticking = false;
    };

    const onScroll = () => {
      if (!ticking) {
        requestAnimationFrame(updateScrollState);
        ticking = true;
      }
    };

    updateScrollState();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [isProductPage]);

  // Signing in returns to the last page visited before the sign-in pages.
  useEffect(() => {
    rememberReturnPath(window.location.pathname + window.location.search);
  }, [location.href]);

  const openQuickAdd = (product: any) => {
    setQuickAddProduct(product);
  };

  const products = (state.products || []).filter(isListed);

  // Pieces that were deleted or hidden stay in saved wishlists but are not shown, so they are not counted.
  const savedIds = state.user ? state.shopWishlist[state.user.id] || [] : [];
  const wishlistCount = products.filter((product) => savedIds.includes(product.id)).length;
  const menuCategories = useMemo(() => countCategories(products), [state.products]);

  // User notifications & wishlist count
  const user = state.user;
  const accountMessages = useMemo(
    () => (user ? [...(state.userNotifications?.[user.id] || []), ...(state.notifications || [])] : []),
    [user, state.userNotifications, state.notifications],
  );

  // Retrieve dynamic homepage layout config
  const isPreview = typeof window !== "undefined" && window.location.search.includes("preview=true");
  const rawLayout = isPreview ? state.homepageLayoutDraft : state.homepageLayout;
  const layout = {
    ...DEFAULT_HOMEPAGE_LAYOUT,
    ...rawLayout,
    announcement: {
      ...DEFAULT_HOMEPAGE_LAYOUT.announcement,
      ...(rawLayout?.announcement || {})
    }
  };

  const isAnnouncementExpired = useMemo(() => {
    if (!layout?.announcement?.countdownActive || !layout?.announcement?.countdownEndsAt) return false;
    const ends = new Date(layout.announcement.countdownEndsAt).getTime();
    return isNaN(ends) || ends <= Date.now();
  }, [layout?.announcement?.countdownActive, layout?.announcement?.countdownEndsAt]);

  const [announcementClientExpired, setAnnouncementClientExpired] = useState(false);

  return (
    <QuickAddContext.Provider value={{ openQuickAdd }}>
      <div className="shop-portal-layout min-h-screen bg-background text-foreground flex flex-col font-sans transition-colors duration-300">
        
        {/* 1. DYNAMIC ANNOUNCEMENT BAR */}
        {isHomepage && layout?.announcement?.enabled && !isAnnouncementExpired && !announcementClientExpired && (
          <div
            style={{ backgroundColor: layout.announcement.backgroundColor }}
            className="w-full text-center py-2.5 text-[10px] font-semibold tracking-widest uppercase text-white animate-in slide-in-from-top-2 duration-300 sticky top-0 z-50"
          >
            {layout.announcement.openIn === "newTab" || (layout.announcement.linkUrl && layout.announcement.linkUrl.startsWith("http")) ? (
              <a
                href={layout.announcement.linkUrl}
                target={layout.announcement.openIn === "newTab" ? "_blank" : undefined}
                rel={layout.announcement.openIn === "newTab" ? "noopener noreferrer" : undefined}
                className="hover:underline"
              >
                {layout.announcement.text}
              </a>
            ) : (
              <Link to={layout.announcement.linkUrl} className="hover:underline">
                {layout.announcement.text}
              </Link>
            )}
            {layout.announcement.countdownActive && (
              <LiveCountdown
                endsAt={layout.announcement.countdownEndsAt}
                onComplete={() => {
                  setAnnouncementClientExpired(true);
                }}
              />
            )}
          </div>
        )}

        {/* Paying and signing in are decisions, so nothing floats around them. */}
        {!isHomepage && !CALM_PAGES.has(location.pathname) && <Particles />}
        {!isProductPage && <BottomNav bagCount={shopCount} onSearch={() => setSearchOpen(true)} />}
        <ImageGuard />
        <ImageWarmup />
        <SearchOverlay isOpen={searchOpen} onClose={() => setSearchOpen(false)} products={products} />

        {/* Premium Full-Width Liquid Glass Header (flush top, left, right) */}
        <div className={cn(
          "sticky top-0 z-50 transition-[transform,opacity] duration-500 ease-out w-full",
          isProductPage && !showNavbar && "-translate-y-28 opacity-0 pointer-events-none"
        )}>
          <header
            className={cn(
              "glass-bar relative flex h-16 w-full items-center justify-between gap-2 border-b border-border py-2.5 pl-4 pr-2 transition-shadow duration-500 sm:px-6 md:h-20",
              scrolled && "shadow-[0_10px_30px_-18px_rgba(0,0,0,0.55)]"
            )}
          >
            {/* Logo */}
            <div className="flex items-center gap-10 z-10">
              {layout?.navigation?.visibleItems?.includes("Logo") !== false && (
                <Link to="/" className="flex items-center transition-transform shrink-0 hover:opacity-90 py-1">
                  <BrandLogo className="h-[34px] sm:h-[43px] w-auto max-w-[155px] sm:max-w-[215px] object-contain" />
                </Link>
              )}

              {/* desktop links */}
              <ul className="hidden items-center gap-1 lg:gap-3 md:flex shrink-0" role="list">
                {[
                  { name: "Fashion", to: "/categories", search: {} },
                  { name: "New", to: "/categories", search: { tag: "New" } },
                  { name: "Trending", to: "/categories", search: { tag: "Trending" } },
                  { name: "Collections", to: "/categories", search: { view: "collections" } },
                ].map((item) => {
                  const searchParams = location.search as any;
                  let isActive = false;
                  if (item.name === "Fashion") {
                    isActive = location.pathname === "/categories" && !searchParams?.view && !searchParams?.tag;
                  } else if (item.name === "New") {
                    isActive = location.pathname === "/categories" && searchParams?.tag === "New";
                  } else if (item.name === "Trending") {
                    isActive = location.pathname === "/categories" && searchParams?.tag === "Trending";
                  } else if (item.name === "Collections") {
                    isActive = location.pathname === "/categories" && searchParams?.view === "collections";
                  }

                  return (
                    <li key={item.name} className="relative shrink-0">
                      <Link
                        to={item.to as any}
                        search={item.search as any}
                        className="nav-hover relative rounded-full px-3 py-1.5 text-base lg:text-lg tracking-[0.04em] font-bold transition-colors duration-300 outline-none focus-visible:ring-2 focus-visible:ring-gold whitespace-nowrap"
                        aria-current={isActive ? "page" : undefined}
                      >
                        <span className={isActive ? "text-gold font-extrabold" : "text-ink-muted hover:text-ink"}>
                          {item.name}
                        </span>
                        {isActive && (
                          <motion.span
                            layoutId="nav-underline"
                            aria-hidden="true"
                            transition={springs.smooth}
                            className="absolute inset-x-3 -bottom-0.5 h-0.5 rounded-full bg-gold"
                          />
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2 z-10">
              <button type="button" aria-label="Search" onClick={() => setSearchOpen(true)} className="icon-hover relative hidden h-11 w-11 cursor-pointer items-center justify-center rounded-full text-ink-muted md:flex">
                <Search size={22} />
              </button>

              <HeaderIconLink to="/wishlist" icon={Heart} label="Wishlist" count={wishlistCount} />
              <HeaderIconLink isBag to="/cart" icon={ShoppingBag} label="Bag" count={shopCount} />

              {(!layout || !layout.navigation || !layout.navigation.visibleItems || layout.navigation.visibleItems.includes("Account")) && (
                <div className="relative group py-2 hidden md:block">
                  <HeaderIconLink to="/account" search={{ tab: "profile" }} icon={User} label="Account" />
                  {/* Dropdown Menu */}
                  <div className="absolute left-1/2 -translate-x-1/2 top-full mt-1 w-52 bg-background/95 backdrop-blur-xl border border-accent/20 rounded-3xl p-4 shadow-[0_10px_40px_rgba(0,0,0,0.3)] dark:shadow-[0_10px_40px_rgba(0,0,0,0.5)] z-[110] opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto motion-hover-menu before:content-[''] before:absolute before:-top-3 before:left-0 before:right-0 before:h-3">
                    <div className="space-y-1.5">
                      {[
                        { tab: "profile", label: "Profile" },
                        { tab: "orders", label: "My Orders" },
                        { tab: "coupons", label: "Wallet and coupons" },
                        { tab: "addresses", label: "Address" },
                      ].map((item) => (
                        <Link
                          key={item.tab}
                          to="/account"
                          search={{ tab: item.tab as any }}
                          className="block text-[11px] uppercase tracking-wider font-bold px-3 py-2 rounded-xl text-muted-foreground hover:text-accent hover:bg-accent/5 transition-all"
                        >
                          {item.label}
                        </Link>
                      ))}

                      <div className="border-t border-white/10 pt-1.5 mt-1.5">
                        {state.user ? (
                          <button
                            type="button"
                            onClick={() => setShowLogoutConfirmModal(true)}
                            className="w-full text-left text-[11px] uppercase tracking-wider font-bold px-3 py-2 rounded-xl text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 transition-all cursor-pointer flex items-center justify-between"
                          >
                            <span>Logout</span>
                            <LogOut className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <Link
                            to="/login"
                            className="block text-[11px] uppercase tracking-wider font-bold px-3 py-2 rounded-xl text-accent hover:text-accent/80 hover:bg-accent/10 transition-all flex items-center justify-between"
                          >
                            <span>Sign In</span>
                            <LogIn className="w-3.5 h-3.5" />
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {user && <NotificationBell key={user.id} userId={user.id} accountMessages={accountMessages} />}

              {/* theme toggle — morphing sun/moon */}
              <motion.button
                type="button"
                aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
                onClick={toggleTheme}
                data-no-press
                whileHover={{ rotate: 8 }}
                whileTap={{ scale: 0.88 }}
                className="relative ml-1 hidden md:flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-[var(--glass-border)] bg-gold/5 text-gold transition-colors duration-300 hover:bg-gold/15 cursor-pointer"
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={theme}
                    initial={{ y: 14, opacity: 0, rotate: -90, scale: 0.5 }}
                    animate={{ y: 0, opacity: 1, rotate: 0, scale: 1 }}
                    exit={{ y: -14, opacity: 0, rotate: 90, scale: 0.5 }}
                    transition={springs.snappy}
                    className="flex"
                  >
                    {theme === "dark" ? (
                      <Sun size={20} />
                    ) : (
                      <Moon size={20} />
                    )}
                  </motion.span>
                </AnimatePresence>
              </motion.button>

              <span className="flex items-center md:hidden">
                <HeaderIconLink to="/wishlist" icon={Heart} label="Wishlist" count={wishlistCount} isOnPhone />
                <MobileMenu
                  categories={menuCategories}
                  userName={user ? user.firstName || user.email : undefined}
                  theme={theme}
                  onToggleTheme={toggleTheme}
                  onSignOut={() => setShowLogoutConfirmModal(true)}
                />
              </span>
            </div>
          </header>

        </div>

        {/* Main Outlet */}
        <PageFade className={cn("flex-1", !isHomepage && !isProductPage && "max-md:!pb-[calc(62px+env(safe-area-inset-bottom)+1.5rem)] md:pb-12")}>
          <Outlet />
        </PageFade>

        {/* Footer: homepage only */}
        {!isHomepage ? null : layout.footer?.enabled !== false ? (
          <footer className="relative z-10 w-full pt-8 sm:pt-14 pb-[calc(62px+env(safe-area-inset-bottom)+1.25rem)] md:pb-12 bg-white/40 dark:bg-black/40 backdrop-blur-xl border-0 !border-none">
            <div className="max-w-7xl mx-auto px-4 sm:px-10 lg:px-16">
              <div className="grid grid-cols-2 gap-x-6 gap-y-6 md:grid-cols-[1.4fr_1fr_1fr_1.2fr] md:gap-10">
                <div className="col-span-2 space-y-3 md:col-span-1">
                  <Link to="/" className="inline-block transition-opacity hover:opacity-90">
                    <BrandLogo className="h-10 sm:h-12 w-auto max-w-[180px] sm:max-w-[220px] object-contain" />
                  </Link>
                  <p className="leading-relaxed text-xs text-muted-foreground">{layout?.footer?.aboutText || "Fashion for women and men, chosen piece by piece."}</p>
                </div>
                <nav aria-label="Shop" className="space-y-3">
                  <div className="text-foreground font-semibold uppercase tracking-wider text-xs">Shop</div>
                  <div className="flex flex-col gap-2">
                    {FOOTER_SHOP_LINKS.map((item) => (
                      <Link key={item.label} to="/categories" search={item.search as any} className="link-slide w-fit hover:text-accent transition-colors font-semibold text-xs text-muted-foreground">
                        {item.label}
                      </Link>
                    ))}
                  </div>
                </nav>
                <div className="space-y-3">
                  <div className="text-foreground font-semibold uppercase tracking-wider text-xs">Help</div>
                  <div className="flex flex-col gap-2">
                    {HELP_PAGES.map(({ label, to }) => (
                      <Link key={label} to={to} className="link-slide w-fit hover:text-accent transition-colors font-semibold text-xs text-muted-foreground">{label}</Link>
                    ))}
                  </div>
                </div>
                <div className="col-span-2 space-y-3 text-xs text-muted-foreground md:col-span-1">
                  <div className="text-foreground font-serif font-semibold uppercase tracking-wider not-mono text-xs">Contact us</div>
                  {contact.phone && <div>Phone: <a href={phoneLink(contact.phone)} className="hover:text-accent transition-colors">{contact.phone}</a></div>}
                  <div>Email: <a href={`mailto:${contact.email}`} className="hover:text-accent transition-colors">{contact.email}</a></div>
                  {contact.address && <div className="not-mono text-xs mt-2 whitespace-pre-line">{contact.address}</div>}
                </div>
              </div>
              <div className="border-t border-white/10 mt-6 pt-4 md:mt-10 md:pt-6 text-center text-[10px] text-muted-foreground">
                © {new Date().getFullYear()} ReeVibes. All rights reserved.
              </div>
            </div>
          </footer>
        ) : (
          <footer className="relative z-10 w-full py-8 text-center text-[10px] text-muted-foreground bg-white/40 dark:bg-black/40 backdrop-blur-xl border-0 !border-none">
            © {new Date().getFullYear()} ReeVibes. All rights reserved.
          </footer>
        )}
      </div>

      <ConfirmHost />
      {user && <PushInvite key={user.id} />}
      <AnimatePresence>
        {quickAddProduct && (
          <QuickAddModal
            key={quickAddProduct.id}
            product={quickAddProduct}
            onClose={() => setQuickAddProduct(null)}
            addToShopCart={addToShopCart}
          />
        )}
      </AnimatePresence>

      {/* Logout Confirmation Modal */}
      <AnimatePresence>
      {showLogoutConfirmModal && (
        <motion.div {...presence.backdrop} role="dialog" aria-modal="true" aria-label="Sign out" className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
          <motion.div {...presence.window} ref={growFromPress} className="liquid-glass border border-white/20 p-6 sm:p-8 max-w-sm w-full rounded-3xl shadow-2xl space-y-6 text-center">
            <div className="w-12 h-12 rounded-full bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400 mx-auto">
              <LogOut className="w-6 h-6" />
            </div>

            <div className="space-y-2">
              <h3 className="font-serif text-xl sm:text-2xl font-bold text-foreground">Confirm Logout</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Are you sure you want to log out of your ReeVibes account?
              </p>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  signOut();
                  setShowLogoutConfirmModal(false);
                  toast.success("Successfully logged out.");
                  navigate({ to: "/" });
                }}
                className="flex-1 bg-rose-500 hover:bg-rose-600 text-white font-bold py-3 rounded-full text-xs uppercase tracking-widest transition-transform active:scale-95 cursor-pointer shadow-lg"
              >
                Okay
              </button>

              <button
                type="button"
                onClick={() => setShowLogoutConfirmModal(false)}
                className="flex-1 border border-white/10 hover:bg-white/10 text-muted-foreground hover:text-foreground font-bold py-3 rounded-full text-xs uppercase tracking-widest transition-all cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {(!layout || layout.chatbot?.enabled !== false) && <AssistantLauncher isRaised={isProductPage} />}
      
    </QuickAddContext.Provider>
  );
}

const CALM_PAGES = new Set(["/cart", "/checkout", "/login", "/register", "/forgot-password"]);

const FOOTER_SHOP_LINKS = [
  { label: "New arrivals", search: { tag: "New" } },
  { label: "Trending", search: { tag: "Trending" } },
  { label: "Women", search: { gender: "Women" } },
  { label: "Men", search: { gender: "Men" } },
  { label: "Collections", search: { view: "collections" } },
];

function QuickAddModal({
  product,
  onClose,
  addToShopCart
}: {
  product: any;
  onClose: () => void;
  addToShopCart: any;
}) {
  const [selectedSize, setSelectedSize] = useState<string | null>(null);
  const [qty, setQty] = useState<number>(1);
  const sheet = useRef<HTMLDivElement>(null);
  const photo = useRef<HTMLImageElement>(null);
  const pull = useDragControls();
  // Phones get a sheet from the bottom edge, larger screens a window from the pressed button.
  const [isSheet] = useState(() => !window.matchMedia("(min-width: 640px)").matches);

  const sizeStock = getSizeStock(product);
  const availableSizes = sizeStock.map(({ size }) => size);
  const stockPerSize = Object.fromEntries(sizeStock.map(({ size, units }) => [size, units]));

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  const handleAdd = () => {
    if (!selectedSize) {
      toast.error("Please select a size.");
      return;
    }
    const item = {
      productId: product.id,
      name: product.name,
      house: product.house,
      price: product.price,
      image: product.image,
      selectedSize,
      qty
    };
    addToShopCart(item);
    flyToBag(photo.current);
    onClose();
  };

  return (
    <motion.div {...presence.backdrop} onClick={onClose} className="fixed inset-0 z-[120] flex items-end justify-center bg-black/70 sm:items-center sm:p-4">
      <motion.div
        ref={(element) => {
          sheet.current = element;
          if (!isSheet) growFromPress(element);
        }}
        {...(isSheet ? presence.sheet : presence.window)}
        drag="y"
        dragListener={false}
        dragControls={pull}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: SHEET_ELASTIC, bottom: 1 }}
        onDragEnd={(_, { offset, velocity }) => {
          if (isThrownAway(offset.y, velocity.y, sheet.current?.offsetHeight ?? 0)) onClose();
        }}
        role="dialog" aria-modal="true" aria-label={`Choose a size for ${product.name}`} onClick={(e) => e.stopPropagation()} className="relative w-full max-w-lg max-h-[90vh] overflow-hidden bg-background border border-border-subtle rounded-t-3xl sm:rounded-3xl shadow-[var(--depth-3)] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-8 text-foreground flex flex-col">
        {/* Phones: pull the sheet down to close it. */}
        <div aria-hidden="true" onPointerDown={(event) => pull.start(event)} className="absolute inset-x-0 top-0 z-[5] flex h-8 touch-none items-start justify-center pt-2.5 sm:hidden">
          <span className="h-1 w-10 rounded-full bg-foreground/20" />
        </div>
        {/* Close Button */}
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 p-3 text-muted-foreground hover:text-foreground transition-colors rounded-full bg-foreground/5 hover:bg-foreground/10 z-10"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Scrollable Content Container */}
        <div className="flex-1 overflow-y-auto pr-1 min-h-0">
          <div className="flex gap-4 md:gap-6 items-start">
            {/* Image */}
            <div className="w-20 sm:w-24 md:w-1/3 aspect-[3/4] bg-foreground/5 rounded-2xl overflow-hidden border border-border-subtle/50 shrink-0">
              <img ref={photo} src={product.image} alt={product.name} className="w-full h-full object-cover" />
            </div>

            {/* Details */}
            <div className="flex-1 min-w-0 pr-6">
              <span className="text-[9px] uppercase tracking-widest text-accent font-bold block">
                {product.house}
              </span>
              <h3 className="font-serif text-base sm:text-lg md:text-xl mt-1 text-foreground font-medium leading-tight">
                {product.name}
              </h3>
              <p className="text-accent font-semibold text-sm sm:text-base mt-1">{product.price}</p>
            </div>
          </div>

          <div className="space-y-4 mt-5">
            {/* Size Selector */}
            <div>
              <label className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold block mb-2">
                Select Size:
              </label>
              <div className="flex flex-wrap gap-2">
                {availableSizes.map((size: string) => {
                  const stock = stockPerSize[size] ?? 0;
                  const hasStock = stock > 0;
                  const isSelected = selectedSize === size;
                  return (
                    <button
                      key={size}
                      disabled={!hasStock}
                      aria-pressed={isSelected}
                      onClick={() => {
                        setSelectedSize(size);
                        setQty((prev) => Math.min(prev, stock));
                      }}
                      className={`text-xs min-w-[48px] h-11 font-bold rounded-full transition-all duration-200 flex items-center justify-center px-3 ${
                        !hasStock
                          ? "opacity-30 bg-foreground/5 line-through text-muted-foreground cursor-not-allowed border border-transparent"
                          : isSelected
                          ? "bg-accent text-white border border-accent"
                          : "bg-foreground/5 hover:bg-foreground/10 text-foreground border border-border-subtle"
                      }`}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quantity Selector */}
            <div>
              <label className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold block mb-2">
                Quantity:
              </label>
              <div className="flex items-center gap-4">
                <div className="flex items-center border border-border-subtle rounded-full bg-foreground/5 p-1">
                  <button
                    aria-label="One fewer"
                    onClick={() => setQty(prev => Math.max(1, prev - 1))}
                    className="w-10 h-10 flex items-center justify-center hover:text-accent transition-colors rounded-full hover:bg-foreground/5"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-8 text-center text-xs font-mono font-bold"><RollingNumber value={qty} /></span>
                  <button
                    aria-label="One more"
                    onClick={() => {
                      const maxStock = selectedSize ? (stockPerSize[selectedSize] ?? 0) : 10;
                      setQty(prev => Math.min(maxStock, prev + 1));
                    }}
                    className="w-10 h-10 flex items-center justify-center hover:text-accent transition-colors rounded-full hover:bg-foreground/5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                {selectedSize && (
                  <span className="text-[10px] text-muted-foreground font-medium">
                    {stockPerSize[selectedSize] ?? 0} items available
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer / Add to Cart Button */}
        <div className="mt-5 pt-4 border-t border-border-subtle shrink-0">
          <button
            onClick={handleAdd}
            disabled={!selectedSize}
            className="gold-btn w-full"
          >
            <ShoppingBag className="w-4 h-4" /> {selectedSize ? "Add to bag" : "Choose a size"}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}


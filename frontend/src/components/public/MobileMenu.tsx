import * as Dialog from "@radix-ui/react-dialog";
import { Link, type LinkProps } from "@tanstack/react-router";
import { ChevronRight, Heart, LogIn, LogOut, MapPin, Menu, Moon, Package, Sun, Ticket, User, X, type ShopIcon } from "@/components/icons";
import { useState } from "react";
import { BrandLogo } from "@/components/theme/ThemeToggle";
import type { CategoryCount } from "@/lib/homepage-content";

const SHOP_LINKS: { label: string; link: LinkProps }[] = [
  { label: "All fashion", link: { to: "/categories" } },
  { label: "New arrivals", link: { to: "/categories", search: { tag: "New" } as never } },
  { label: "Trending", link: { to: "/categories", search: { tag: "Trending" } as never } },
  { label: "Collections", link: { to: "/categories", search: { view: "collections" } as never } },
];

const ACCOUNT_LINKS: { label: string; icon: ShopIcon; link: LinkProps }[] = [
  { label: "My details", icon: User, link: { to: "/account", search: { tab: "profile" } } },
  { label: "My orders", icon: Package, link: { to: "/account", search: { tab: "orders" } } },
  { label: "Wishlist", icon: Heart, link: { to: "/wishlist" } },
  { label: "Coupons and wallet", icon: Ticket, link: { to: "/account", search: { tab: "coupons" } } },
  { label: "Addresses", icon: MapPin, link: { to: "/account", search: { tab: "addresses" } } },
];

type Props = {
  categories: CategoryCount[];
  userName?: string;
  theme: string;
  onToggleTheme: () => void;
  onSignOut: () => void;
};

const ROW = "flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-left text-[15px] transition-colors active:bg-foreground/5";

/** Side panel for phones: shopping first, then the shopper's own pages. */
export function MobileMenu({ categories, userName, theme, onToggleTheme, onSignOut }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);
  const ThemeIcon = theme === "dark" ? Sun : Moon;

  return (
    <Dialog.Root open={isOpen} onOpenChange={setIsOpen}>
      <Dialog.Trigger aria-label="Open menu" className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-ink transition-transform active:scale-90 md:hidden">
        <Menu size={22} strokeWidth={1.8} />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[150] bg-black/55 data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 md:hidden" />
        <Dialog.Content
          aria-describedby={undefined}
          className="shop-portal-layout fixed inset-y-0 right-0 z-[160] flex w-[min(86vw,22rem)] flex-col bg-background text-foreground shadow-2xl outline-none duration-300 data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right md:hidden"
        >
          <Dialog.Title className="sr-only">Menu</Dialog.Title>
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-border-subtle pl-5 pr-3">
            <BrandLogo className="h-8 w-auto max-w-[150px] object-contain" />
            <Dialog.Close aria-label="Close menu" className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full transition-transform active:scale-90">
              <X size={21} />
            </Dialog.Close>
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain px-2 pb-6 pt-3">
            <nav aria-label="Shop">
              {SHOP_LINKS.map(({ label, link }) => (
                <Link key={label} {...link} onClick={close} className="flex min-h-12 items-center justify-between rounded-xl px-3 font-serif text-xl active:bg-foreground/5">
                  {label}
                  <ChevronRight size={18} aria-hidden="true" className="text-accent" />
                </Link>
              ))}
            </nav>
            {categories.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-2 px-3">
                {categories.map(({ name }) => (
                  <li key={name}>
                    <Link to="/categories" search={{ category: name }} onClick={close} className="flex min-h-10 items-center rounded-full border border-border px-4 text-sm active:bg-foreground/5">
                      {name}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <div aria-hidden="true" className="mx-3 my-4 border-t-2 border-dashed border-gold/50" />
            <nav aria-label="Your account">
              {ACCOUNT_LINKS.map(({ label, icon: Icon, link }) => (
                <Link key={label} {...link} onClick={close} className={ROW}>
                  <Icon size={18} aria-hidden="true" className="text-accent" /> {label}
                </Link>
              ))}
            </nav>
            <button type="button" onClick={onToggleTheme} className={ROW}>
              <ThemeIcon size={18} aria-hidden="true" className="text-accent" /> {theme === "dark" ? "Light theme" : "Dark theme"}
            </button>
          </div>

          <div className="shrink-0 border-t border-border-subtle p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            {userName ? (
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate text-sm">Signed in as <b>{userName}</b></span>
                <button type="button" onClick={() => { close(); onSignOut(); }} className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2 px-2 text-sm font-semibold text-rose-500">
                  <LogOut size={16} /> Sign out
                </button>
              </div>
            ) : (
              <Link to="/login" onClick={close} className="gold-btn w-full">
                <LogIn size={16} /> Sign in
              </Link>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

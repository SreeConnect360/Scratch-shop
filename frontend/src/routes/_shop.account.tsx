import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";
import { AccountShell } from "@/components/account/AccountShell";
import { AddressesSection } from "@/components/account/AddressesSection";
import { CouponsSection } from "@/components/account/CouponsSection";
import { ProfileSection } from "@/components/account/ProfileSection";
import { User } from "@/components/icons";
import { SignInGate } from "@/components/shop/SignInGate";
import { usePortal } from "@/lib/portal-state";

/** Old links still open: "wallet" shows coupons; orders and the wishlist have pages of their own. */
const searchSchema = z.object({
  tab: z.enum(["profile", "addresses", "coupons", "wallet", "orders", "returns", "wishlist"]).catch("profile"),
});

export const Route = createFileRoute("/_shop/account")({
  validateSearch: (search) => searchSchema.parse(search),
  beforeLoad: ({ search: { tab } }) => {
    if (tab === "wishlist") throw redirect({ to: "/wishlist" });
    if (tab === "orders" || tab === "returns") throw redirect({ to: "/orders", search: { tab: tab === "returns" ? "returns" : "history" } });
  },
  head: () => ({ meta: [{ title: "My account — ReeVibes" }] }),
  component: AccountPage,
});

function AccountPage() {
  const { user } = usePortal().state;
  const { tab } = Route.useSearch();

  if (!user) {
    return (
      <SignInGate
        icon={User}
        title="Your account"
        text="Sign in to manage your profile, addresses and coupons."
        benefits={["Saved addresses for faster checkout", "Coupons and wallet in one place", "Orders, invoices and returns"]}
      />
    );
  }
  if (tab === "addresses") {
    return <AccountShell active="addresses" title="Your addresses"><AddressesSection user={user} /></AccountShell>;
  }
  if (tab === "coupons" || tab === "wallet") {
    return <AccountShell active="coupons" title="Coupons and gift cards"><CouponsSection user={user} /></AccountShell>;
  }
  return <AccountShell active="profile" title="Your profile"><ProfileSection key={user.id} user={user} /></AccountShell>;
}

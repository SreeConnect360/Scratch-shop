import { createFileRoute, notFound } from "@tanstack/react-router";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { getHostname, isShopHost } from "@/lib/admin-address";

export const Route = createFileRoute("/admin/")({
  // Customers' addresses have no admin panel: it answers like any other page that does not exist.
  beforeLoad: () => {
    if (isShopHost(getHostname())) throw notFound();
  },
  head: () => ({ meta: [{ title: "Shop Admin — ReeVibes" }] }),
  component: AdminLayout,
});

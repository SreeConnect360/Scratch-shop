import { createFileRoute } from "@tanstack/react-router";
import { AdminLayout } from "@/components/layout/AdminLayout";

export const Route = createFileRoute("/admin/")({
  head: () => ({ meta: [{ title: "Shop Admin — ReeVibes" }] }),
  component: AdminLayout,
});

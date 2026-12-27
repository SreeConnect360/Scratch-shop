import { useState } from "react";
import { Download } from "lucide-react";
import { AdminCard, StatusChip } from "@/components/layout/AdminCommon";
import {
  CUSTOMER_FILTERS, CUSTOMER_SORTS, buildCustomerSheets, findCustomers,
  type CustomerFilter, type CustomerRecord, type CustomerSort,
} from "@/lib/customer-records";
import { downloadWorkbook } from "@/lib/export-workbook";
import { FIELD_CLASS } from "../AdminField";
import { formatRupees } from "../fulfillment/fulfillment-view";
import { ActionButton, SearchBox, useAction } from "../fulfillment/shared";

interface CustomersPanelProps {
  customers: CustomerRecord[];
  onOpen: (id: string) => void;
  onRefresh: () => Promise<void>;
}

const count = (total: number, one: string, many = `${one}s`) => `${total} ${total === 1 ? one : many}`;

export function CustomersPanel({ customers, onOpen, onRefresh }: CustomersPanelProps) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<CustomerFilter>("all");
  const [sort, setSort] = useState<CustomerSort>("newest");
  const { busy, run } = useAction();

  const visible = findCustomers(customers, { search, filter, sort });
  const isNarrowed = visible.length < customers.length;
  const download = (key: string, name: string, list: CustomerRecord[]) =>
    run(key, () => downloadWorkbook(name, buildCustomerSheets(list)), () => `${count(list.length, "customer")} saved to Excel.`);

  return (
    <AdminCard className="space-y-5 max-sm:p-4">
      <div className="flex flex-wrap items-center gap-2">
        <p role="status" className="mr-auto text-sm text-muted-foreground">{isNarrowed ? `${visible.length} of ${count(customers.length, "customer")}` : count(customers.length, "customer")}. Open one to see everything they did in the shop.</p>
        <ActionButton variant="ghost" isBusy={busy === "refresh"} onClick={() => void run("refresh", onRefresh, () => "Customers are up to date.")}>Refresh</ActionButton>
        <ActionButton variant="accent" isBusy={busy === "all"} disabled={customers.length === 0} onClick={() => void download("all", "customers", customers)}>
          <Download className="h-3.5 w-3.5" aria-hidden="true" /> Export all customers
        </ActionButton>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
        <div className="max-sm:col-span-2"><SearchBox label="Search name, email, phone or order" value={search} onChange={setSearch} /></div>
        <select aria-label="Show" value={filter} onChange={(event) => setFilter(event.target.value as CustomerFilter)} className={FIELD_CLASS}>
          {CUSTOMER_FILTERS.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select>
        <select aria-label="Sort by" value={sort} onChange={(event) => setSort(event.target.value as CustomerSort)} className={FIELD_CLASS}>
          {CUSTOMER_SORTS.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select>
      </div>

      {isNarrowed && visible.length > 0 && (
        <ActionButton isBusy={busy === "shown"} onClick={() => void download("shown", "customers-shown", visible)}>Export only these {visible.length}</ActionButton>
      )}

      {visible.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">{customers.length === 0 ? "Nobody has signed up yet." : "No customer matches that."}</p>
      ) : (
        <ul className="divide-y divide-border-subtle">
          {visible.map((customer) => (
            <li key={customer.id}>
              <button
                type="button"
                onClick={() => onOpen(customer.id)}
                className="grid w-full cursor-pointer items-center gap-x-6 gap-y-2 rounded-lg px-2 py-4 text-left transition-colors hover:bg-foreground/5 focus-visible:outline-2 focus-visible:outline-accent md:grid-cols-[minmax(0,1.6fr)_minmax(0,1.4fr)_8rem]"
              >
                <span className="min-w-0">
                  <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <span className="truncate">{customer.name}</span>
                    {customer.status !== "Active" && <StatusChip status={customer.status} tone="danger" />}
                  </span>
                  <span className="mt-1 block truncate text-xs text-muted-foreground">{customer.email}{customer.phone && ` · ${customer.phone}`}</span>
                </span>
                <span className="text-xs text-muted-foreground">
                  {[
                    count(customer.orders.length, "order"),
                    customer.returns.length > 0 && count(customer.returns.length, "return"),
                    customer.bag.length > 0 && `${customer.bag.length} in bag`,
                    customer.wishlist.length > 0 && `${customer.wishlist.length} in wishlist`,
                    customer.wallet > 0 && `${formatRupees(customer.wallet)} wallet`,
                  ].filter(Boolean).join(" · ")}
                </span>
                <span className="text-sm tabular-nums text-foreground md:text-right">{formatRupees(customer.spent)} <span className="text-xs text-muted-foreground">spent</span></span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </AdminCard>
  );
}

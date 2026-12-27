import { useState, type ReactNode } from "react";
import { Download } from "lucide-react";
import { StatusChip } from "@/components/layout/AdminCommon";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { buildCustomerSheets, type CustomerRecord } from "@/lib/customer-records";
import { downloadWorkbook } from "@/lib/export-workbook";
import { ConfirmDialog } from "../ConfirmDialog";
import { describePayment, formatRupees, formatWhen, getStatusTone, summarizeItems } from "../fulfillment/fulfillment-view";
import { ActionButton, Detail, ItemLine, StageTabs, useAction } from "../fulfillment/shared";
import { WalletCreditForm } from "./WalletCreditForm";

const SECTIONS = [
  { id: "orders", label: "Orders" },
  { id: "returns", label: "Returns" },
  { id: "bag", label: "Bag" },
  { id: "wishlist", label: "Wishlist" },
  { id: "addresses", label: "Addresses" },
] as const;
type Section = (typeof SECTIONS)[number]["id"];

const EMPTY_TEXT: Record<Section, string> = {
  orders: "No orders yet.",
  returns: "No returns.",
  bag: "The bag is empty.",
  wishlist: "Nothing saved to the wishlist.",
  addresses: "No saved addresses.",
};

interface CustomerProfileProps {
  customer: CustomerRecord;
  onClose: () => void;
  onOpenOrder: (orderId: string) => void;
  addWalletCredit: (userId: string, amount: number, message?: string) => Promise<void>;
  suspend: (id: string) => void;
  reactivate: (id: string) => void;
}

interface RecordLineProps {
  title: string;
  note: string;
  amount: number;
  status: string;
  children?: ReactNode;
}

function RecordLine({ title, note, amount, status, children }: RecordLineProps) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
      <div className="min-w-0 flex-1 basis-56">
        <p className="truncate text-sm text-foreground">{title}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{note}</p>
      </div>
      <StatusChip status={status} tone={getStatusTone(status)} />
      <span className="text-sm tabular-nums">{formatRupees(amount)}</span>
      {children}
    </li>
  );
}

export function CustomerProfile({ customer, onClose, onOpenOrder, addWalletCredit, suspend, reactivate }: CustomerProfileProps) {
  const [section, setSection] = useState<Section>("orders");
  const [isSuspending, setIsSuspending] = useState(false);
  const { busy, run } = useAction();
  const isSuspended = customer.status === "Suspended";
  const counts = Object.fromEntries(SECTIONS.map(({ id }) => [id, customer[id].length])) as Record<Section, number>;

  const lines: Record<Section, ReactNode> = {
    orders: customer.orders.map((order) => (
      <RecordLine key={order.id} title={summarizeItems(order)} note={`${order.id} · ${formatWhen(order.date)} · ${describePayment(order)}`} amount={order.total} status={order.status}>
        <ActionButton variant="ghost" onClick={() => onOpenOrder(order.id)}>Open</ActionButton>
      </RecordLine>
    )),
    returns: customer.returns.map((request) => (
      <RecordLine key={request.id} title={request.productName} note={`${request.reason} · order ${request.orderId} · ${formatWhen(request.createdAt)}`} amount={request.refundAmount} status={request.status} />
    )),
    bag: customer.bag.map((item, index) => <ItemLine key={`${item.productId}-${index}`} item={item} />),
    wishlist: customer.wishlist.map((product) => (
      <li key={product.id} className="flex items-center gap-3 py-2">
        {product.image && <img src={product.image} alt="" width={40} height={52} loading="lazy" className="h-13 w-10 shrink-0 rounded object-cover" />}
        <span className="min-w-0 flex-1 truncate text-sm">{product.name}</span>
        {product.price !== undefined && <span className="text-sm tabular-nums">{formatRupees(Number(String(product.price).replace(/[^\d.]/g, "")))}</span>}
      </li>
    )),
    addresses: customer.addresses.map((address) => <li key={address} className="py-3 text-sm">{address}</li>),
  };

  return (
    <>
      <Dialog open onOpenChange={(next) => !next && onClose()}>
        <DialogContent className="max-h-[92dvh] max-w-3xl overflow-y-auto max-sm:p-4">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-3 pr-8 font-serif text-2xl font-normal">
              {customer.name} <StatusChip status={customer.status} tone={isSuspended ? "danger" : "success"} />
            </DialogTitle>
            <DialogDescription className="text-left">
              {customer.id} · joined {customer.joined || "—"} · last signed in {formatWhen(customer.lastLogin)}
            </DialogDescription>
          </DialogHeader>

          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Detail label="Email">{customer.email || "—"}</Detail>
            <Detail label="Phone">{customer.phone || "—"}{customer.isPhoneFromAddress && <span className="block text-xs text-muted-foreground">from their address</span>}</Detail>
            <Detail label="Spent">{formatRupees(customer.spent)}</Detail>
            <Detail label="Gender">{customer.gender || "—"}</Detail>
            <Detail label="Date of birth">{customer.dob || "—"}</Detail>
            <Detail label="Country">{customer.country || "—"}</Detail>
          </dl>

          <section aria-label="Shopping activity" className="min-w-0">
            <StageTabs label="Shopping activity" stages={SECTIONS} counts={counts} active={section} onSelect={setSection} />
            {counts[section] === 0
              ? <p className="py-8 text-center text-sm text-muted-foreground">{EMPTY_TEXT[section]}</p>
              : <ul className="divide-y divide-border-subtle">{lines[section]}</ul>}
          </section>

          <section aria-label="Wallet" className="border-t border-border-subtle pt-5">
            <WalletCreditForm customerId={customer.id} balance={customer.wallet} addWalletCredit={addWalletCredit} />
          </section>

          <div className="flex flex-wrap gap-2 border-t border-border-subtle pt-4">
            <ActionButton
              isBusy={busy === "export"}
              onClick={() => void run("export", () => downloadWorkbook(`customer-${customer.id}`, buildCustomerSheets([customer])), () => "Saved to Excel.")}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" /> Export this customer
            </ActionButton>
            {isSuspended
              ? <ActionButton onClick={() => reactivate(customer.id)}>Allow sign-in again</ActionButton>
              : <ActionButton variant="danger" onClick={() => setIsSuspending(true)}>Suspend account</ActionButton>}
          </div>
        </DialogContent>
      </Dialog>

      {isSuspending && (
        <ConfirmDialog
          title={`Suspend ${customer.name}?`}
          description="They cannot sign in or order until you allow it again. Their orders and wallet stay as they are."
          confirmLabel="Suspend account"
          onCancel={() => setIsSuspending(false)}
          onConfirm={() => { suspend(customer.id); setIsSuspending(false); }}
        />
      )}
    </>
  );
}

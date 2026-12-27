import { useState } from "react";
import { Bell } from "lucide-react";
import { AdminCard } from "@/components/layout/AdminCommon";
import type { Product } from "@/lib/data";
import {
  blankDraft, draftForCoupon, draftForProduct, findDraftProblem, MAX_BODY, MAX_TITLE, SHOP_PAGES,
  type AdminNotificationKind, type NotificationDraft,
} from "@/lib/notification-draft";
import type { usePortal } from "@/lib/portal-state";
import { isPublished } from "@/lib/product-draft";
import { getCollectionSlug } from "@/lib/slug";
import { cn } from "@/lib/utils";
import { AdminField, FIELD_CLASS, TEXTAREA_CLASS } from "../AdminField";
import { ConfirmDialog } from "../ConfirmDialog";
import { ActionButton } from "../fulfillment/shared";

type PortalState = ReturnType<typeof usePortal>["state"];

const KINDS: { id: AdminNotificationKind; label: string }[] = [
  { id: "product", label: "Product" },
  { id: "coupon", label: "Coupon" },
  { id: "info", label: "Information" },
];

interface NotificationComposerProps {
  products: Product[];
  coupons: PortalState["coupons"];
  buckets: PortalState["buckets"];
  customers: PortalState["users"];
  isSending: boolean;
  /** Resolves to true once the message is out. */
  onSend: (draft: NotificationDraft) => Promise<boolean>;
}

export function NotificationComposer({ products, coupons, buckets, customers, isSending, onSend }: NotificationComposerProps) {
  const [draft, setDraft] = useState<NotificationDraft>(() => blankDraft("product"));
  const [isConfirming, setIsConfirming] = useState(false);
  const [hasTried, setHasTried] = useState(false);
  const edit = (change: Partial<NotificationDraft>) => setDraft((current) => ({ ...current, ...change }));

  const forSale = products.filter(isPublished);
  const usableCoupons = coupons.filter(({ active }) => active);
  const collections = buckets.filter(({ hidden }) => !hidden);
  const receiver = customers.find(({ id }) => id === draft.userId);
  const audience = receiver ? `${receiver.firstName} ${receiver.lastName}`.trim() || receiver.email : `all ${customers.length} customers`;
  const problem = findDraftProblem(draft);

  const changeKind = (kind: AdminNotificationKind) => {
    setHasTried(false);
    setDraft((current) => ({ ...blankDraft(kind), userId: current.userId }));
  };
  const chooseProduct = (id: string) => {
    const product = forSale.find((option) => option.id === id);
    edit(product ? draftForProduct(product) : { itemId: "" });
  };
  const chooseCoupon = (code: string) => {
    const coupon = usableCoupons.find((option) => option.code === code);
    edit(coupon ? draftForCoupon(coupon) : { itemId: "" });
  };
  const send = async () => {
    const isSent = await onSend(draft);
    setIsConfirming(false);
    if (isSent) changeKind(draft.kind);
  };

  return (
    <AdminCard>
      <form
        className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]"
        onSubmit={(event) => {
          event.preventDefault();
          setHasTried(true);
          if (!problem) setIsConfirming(true);
        }}
      >
        <div className="space-y-4">
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-foreground">What is it about?</legend>
            <div className="flex flex-wrap gap-2">
              {KINDS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={draft.kind === id}
                  onClick={() => changeKind(id)}
                  className={cn(
                    "min-h-10 cursor-pointer rounded-lg border px-4 text-sm transition-colors",
                    draft.kind === id ? "border-accent bg-accent/10 font-medium text-foreground" : "border-foreground/15 text-muted-foreground hover:text-foreground",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </fieldset>

          {draft.kind === "product" && (
            <AdminField label="Product" hint="Fills in the text below. You can change it.">
              <select value={draft.itemId} onChange={(event) => chooseProduct(event.target.value)} className={FIELD_CLASS}>
                <option value="">Choose a product</option>
                {forSale.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.price}</option>)}
              </select>
            </AdminField>
          )}
          {draft.kind === "coupon" && (
            <AdminField label="Coupon" hint={usableCoupons.length > 0 ? "Fills in the text below. You can change it." : "No coupon is on. Add one on the Coupons page first."}>
              <select value={draft.itemId} onChange={(event) => chooseCoupon(event.target.value)} className={FIELD_CLASS}>
                <option value="">Choose a coupon</option>
                {usableCoupons.map(({ code }) => <option key={code} value={code}>{code}</option>)}
              </select>
            </AdminField>
          )}

          <AdminField label="Title">
            <input value={draft.title} maxLength={MAX_TITLE} onChange={(event) => edit({ title: event.target.value })} className={FIELD_CLASS} />
          </AdminField>
          <AdminField label="Message">
            <textarea rows={3} value={draft.body} maxLength={MAX_BODY} onChange={(event) => edit({ body: event.target.value })} className={TEXTAREA_CLASS} />
          </AdminField>

          <div className="grid gap-4 sm:grid-cols-2">
            <AdminField label="Page it opens">
              <select value={draft.link} onChange={(event) => edit({ link: event.target.value })} className={FIELD_CLASS}>
                {draft.kind === "product" && draft.itemId && <option value={draft.link.startsWith("/product/") ? draft.link : ""}>The product</option>}
                {SHOP_PAGES.map(({ path, label }) => <option key={label} value={path}>{label}</option>)}
                {collections.map((bucket) => (
                  <option key={bucket.id} value={`/categories?bucketId=${getCollectionSlug(bucket, buckets)}`}>Collection: {bucket.name}</option>
                ))}
              </select>
            </AdminField>
            <AdminField label="Send to">
              <select value={draft.userId} onChange={(event) => edit({ userId: event.target.value })} className={FIELD_CLASS}>
                <option value="">All customers</option>
                {customers.map(({ id, firstName, lastName, email }) => (
                  <option key={id} value={id}>{`${firstName} ${lastName}`.trim() || "No name"} · {email}</option>
                ))}
              </select>
            </AdminField>
          </div>
          <AdminField label="Picture link" hint="Optional.">
            <input type="url" inputMode="url" placeholder="https://" value={draft.image} onChange={(event) => edit({ image: event.target.value })} className={FIELD_CLASS} />
          </AdminField>
        </div>

        <div className="space-y-4 lg:border-l lg:border-border-subtle lg:pl-6">
          <p className="text-sm font-medium text-foreground">How it looks</p>
          <div className="flex gap-3 rounded-2xl border border-border-subtle bg-background p-4">
            {draft.image.trim() ? (
              <img src={draft.image.trim()} alt="" className="h-14 w-11 shrink-0 rounded-lg object-cover" />
            ) : (
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent"><Bell className="h-4 w-4" /></span>
            )}
            <div className="min-w-0">
              <p className="break-words text-sm font-semibold leading-snug text-foreground">{draft.title.trim() || "Title"}</p>
              <p className="mt-0.5 break-words text-xs leading-relaxed text-muted-foreground">{draft.body.trim() || "Message"}</p>
            </div>
          </div>
          {hasTried && problem && <p role="alert" className="text-sm text-rose-500">{problem}</p>}
          <ActionButton type="submit" variant="accent" isBusy={isSending}>Send</ActionButton>
        </div>
      </form>

      {isConfirming && (
        <ConfirmDialog
          title={`Send to ${audience}?`}
          description={`“${draft.title.trim()}” shows in the shop right away and in the browsers of everyone who allows it. Messages already shown by a browser can't be taken back.`}
          confirmLabel="Send"
          isBusy={isSending}
          onConfirm={() => void send()}
          onCancel={() => setIsConfirming(false)}
        />
      )}
    </AdminCard>
  );
}

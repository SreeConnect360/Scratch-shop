import type { ReactNode } from "react";
import type { Product } from "@/lib/data";
import { getDefaultTitle, getSectionTitle, hasEditableTitle, isBanner, type HomepageLayout } from "@/lib/homepage-layout";
import type { ProductReview } from "@/lib/portal-state";
import type { Bucket } from "@/lib/supabase-buckets";
import { AdminField, FIELD_CLASS, TEXTAREA_CLASS } from "../AdminField";
import { ProductPicker } from "../ProductPicker";
import { CategoryTileFields } from "./CategoryTileFields";
import { LinkField, PictureField, TextField, type Section, type UpdateSection } from "./fields";
import { SlideFields } from "./SlideFields";

interface SectionEditorProps {
  id: string;
  layout: HomepageLayout;
  products: Product[];
  buckets: Bucket[];
  reviews: ProductReview[];
  onChange: (id: string, patch: Section) => void;
}

const MAX_NEW_ARRIVALS = 12;

function Check({ label, isChecked, onChange }: { label: string; isChecked: boolean; onChange: (isChecked: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-foreground">
      <input type="checkbox" className="h-5 w-5 shrink-0 accent-accent" checked={isChecked} onChange={(event) => onChange(event.target.checked)} />
      {label}
    </label>
  );
}

const Note = ({ children }: { children: ReactNode }) => <p className="max-w-prose text-sm text-muted-foreground">{children}</p>;
const toggle = (ids: string[], id: string, isOn: boolean) => (isOn ? [...ids, id] : ids.filter((other) => other !== id));

/** Exactly the fields the shop reads for each section. */
export function SectionEditor({ id, layout, products, buckets, reviews, onChange }: SectionEditorProps) {
  const section: Section = layout[id] ?? {};
  const update: UpdateSection = (patch) => onChange(id, patch);
  const text = (field: string, label: string, hint?: string) => (
    <TextField label={label} hint={hint} value={section[field]} onChange={(value) => update({ [field]: value })} />
  );

  const automatic = (label: string, note: string) => (
    <>
      <Check label={label} isChecked={Boolean(section.autoMode)} onChange={(autoMode) => update({ autoMode })} />
      {section.autoMode ? (
        <Note>{note}</Note>
      ) : (
        <ProductPicker products={products} selectedIds={section.manualProducts ?? []} emptyText="Nothing picked, so the shop chooses for you." onChange={(manualProducts) => update({ manualProducts })} />
      )}
    </>
  );

  const editors: Record<string, () => ReactNode> = {
    announcement: () => (
      <>
        <div className="grid gap-4 sm:grid-cols-2">
          {text("text", "Message")}
          <LinkField value={section.linkUrl} buckets={buckets} onChange={(linkUrl) => update({ linkUrl })} />
          <AdminField label="The link opens in">
            <select className={FIELD_CLASS} value={section.openIn || "sameTab"} onChange={(event) => update({ openIn: event.target.value })}>
              <option value="sameTab">The same tab</option>
              <option value="newTab">A new tab</option>
            </select>
          </AdminField>
          <AdminField label="Colour">
            <input type="color" className={`${FIELD_CLASS} cursor-pointer p-1!`} value={section.backgroundColor || "#7c2d12"} onChange={(event) => update({ backgroundColor: event.target.value })} />
          </AdminField>
        </div>
        <Check label="Show a countdown, and hide the message when it ends" isChecked={Boolean(section.countdownActive)} onChange={(countdownActive) => update({ countdownActive })} />
        {section.countdownActive && (
          <TextField
            label="Countdown ends"
            hint={new Date(section.countdownEndsAt || 0).getTime() < Date.now() ? "This time has passed, so shoppers do not see the message. Choose a later one." : undefined}
            type="datetime-local"
            value={String(section.countdownEndsAt ?? "").slice(0, 16)}
            onChange={(value) => update({ countdownEndsAt: value ? `${value}:00` : "" })}
          />
        )}
      </>
    ),
    hero: () => <SlideFields slides={section.banners ?? []} buckets={buckets} shape="aspect-[16/9]" hasClickArea onChange={(banners) => update({ banners })} />,
    categories: () => (
      <>
        {text("subtitle", "Small text above the heading", "Leave empty to hide it.")}
        <CategoryTileFields tiles={section.items ?? []} buckets={buckets} onChange={(items) => update({ items })} />
      </>
    ),
    trending: () => automatic("Choose automatically", "Ranked by what shoppers view, add to their bag and buy."),
    newArrivals: () => (
      <>
        <div className="max-w-40">
          <TextField
            label="How many products"
            type="number"
            value={layout.newArrival?.productCount ?? section.productCount ?? 5}
            onChange={(value) => onChange("newArrival", { productCount: Math.min(MAX_NEW_ARRIVALS, Math.max(1, Math.round(Number(value)) || 1)) })}
          />
        </div>
        <Note>Your newest products appear here by themselves.</Note>
      </>
    ),
    campaign: () => (
      <>
        <div className="grid gap-4 sm:grid-cols-2">
          {text("heading", "Heading")}
          {text("ctaText", "Button")}
          <LinkField value={section.redirectUrl} buckets={buckets} onChange={(redirectUrl) => update({ redirectUrl })} />
        </div>
        <PictureField label="Photo" field="image" section={section} shape="aspect-[16/10]" onChange={update} />
      </>
    ),
    collections: () => (
      <>
        <div className="grid gap-4 sm:grid-cols-2">
          <AdminField label="Bucket to show" hint="Its products appear in a line under the cover photo. Its name is the heading unless you type one above.">
            <select
              className={FIELD_CLASS}
              value={buckets.find((bucket) => [bucket.id, bucket.name].includes(section.bucketId || section.collectionId))?.id ?? ""}
              onChange={(event) => {
                const bucket = buckets.find((entry) => entry.id === event.target.value);
                update({ bucketId: event.target.value, collectionId: bucket?.name ?? "" });
              }}
            >
              <option value="">The first bucket with products</option>
              {buckets.map((bucket) => <option key={bucket.id} value={bucket.id}>{bucket.name}{bucket.hidden ? " (hidden)" : ""}</option>)}
            </select>
          </AdminField>
        </div>
        <PictureField label="Cover photo" field="coverImage" section={section} shape="aspect-[3/1]" onChange={update} />
      </>
    ),
    showroom: () => (
      <>
        <Note>The clothes rail from the Collections page, with the pieces of one bucket. Shoppers swipe it and tap a piece to look closer.</Note>
        <div className="max-w-80">
          <AdminField label="Bucket on the rail">
            <select className={FIELD_CLASS} value={buckets.find(({ id: bucketId }) => bucketId === section.bucketId)?.id ?? ""} onChange={(event) => update({ bucketId: event.target.value })}>
              <option value="">The first bucket with products</option>
              {buckets.map((bucket) => <option key={bucket.id} value={bucket.id}>{bucket.name}{bucket.hidden ? " (hidden)" : ""}</option>)}
            </select>
          </AdminField>
        </div>
      </>
    ),
    bestSellers: () => automatic("Rank by real sales", "Until at least three products have sold, this shows a mix called “More to discover”."),
    limitedStock: () => (
      <div className="max-w-60">
        <TextField label="Show products with this many units or fewer" type="number" value={section.threshold ?? 5} onChange={(value) => update({ threshold: Math.max(1, Math.round(Number(value)) || 1) })} />
      </div>
    ),
    influencerPicks: () => <ProductPicker products={products} selectedIds={section.products ?? []} emptyText="Pick products to show this section." onChange={(ids) => update({ products: ids })} />,
    reviews: () => {
      const featured: string[] = section.featuredReviewIds ?? [];
      const approved = reviews.filter((review) => !review.status || review.status === "Approved");
      if (approved.length === 0) return <Note>There are no approved reviews yet. The section appears once there is one.</Note>;
      return (
        <>
          <Note>Tick the reviews to show. With none ticked, every approved review appears.</Note>
          <ul className="max-h-96 divide-y divide-border-subtle overflow-y-auto">
            {approved.map((review) => (
              <li key={review.id} className="py-1">
                <Check label={`${review.rating}★ ${review.userName}: “${review.comment}”`} isChecked={featured.includes(review.id)} onChange={(isOn) => update({ featuredReviewIds: toggle(featured, review.id, isOn) })} />
              </li>
            ))}
          </ul>
        </>
      );
    },
    recentlyViewed: () => <Note>Each shopper sees the products they opened last. New visitors do not see this section.</Note>,
    brandStory: () => (
      <>
        <TextField label="Heading" placeholder="Quiet luxury, loudly crafted." value={section.title} onChange={(title) => update({ title })} />
        <AdminField label="Story"><textarea rows={5} className={TEXTAREA_CLASS} value={section.text ?? ""} onChange={(event) => update({ text: event.target.value })} /></AdminField>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Button" value={section.buttonText ?? section.linkText} onChange={(value) => update({ buttonText: value, linkText: value })} />
          <LinkField value={section.redirectUrl ?? section.linkUrl} buckets={buckets} onChange={(value) => update({ redirectUrl: value, linkUrl: value })} />
          <TextField label="Photo" type="url" value={section.image1} onChange={(value) => update({ image1: value.trim() })} />
        </div>
        {section.image1 && <img src={section.image1} alt="" className="h-32 w-fit rounded-lg object-cover" />}
      </>
    ),
    footer: () => (
      <>
        <AdminField label="About the store"><textarea rows={3} className={TEXTAREA_CLASS} value={section.aboutText ?? ""} onChange={(event) => update({ aboutText: event.target.value })} /></AdminField>
        <Note>Email, phone and address are under Contact details in the menu.</Note>
      </>
    ),
    chatbot: () => <Note>A chat button in the corner of the shop that helps shoppers find products and orders. Use the switch above to turn it on or off.</Note>,
  };

  const renderAdded = () => {
    if (isBanner(id)) {
      return (
        <>
          <TextField label="Name in this list" hint="Only you see this." value={section.name ?? section.title} onChange={(name) => update({ name })} />
          <SlideFields slides={section.banners ?? [section]} buckets={buckets} shape="aspect-[21/9]" onChange={(banners) => update({ banners })} />
        </>
      );
    }
    if (id.startsWith("bucket-")) return <Note>This shows the bucket “{buckets.find((bucket) => bucket.id === section.id)?.name ?? "that was deleted"}”. Change its products under Buckets.</Note>;
    const bucketIds: string[] = section.bucketIds ?? [];
    return (
      <>
        <div className="grid gap-4 sm:grid-cols-2">
          {text("name", "Heading")}
          {text("subname", "Small text above the heading")}
        </div>
        <fieldset>
          <legend className="text-sm font-medium text-foreground">Buckets</legend>
          <div className="grid sm:grid-cols-2">
            {buckets.map((bucket) => <Check key={bucket.id} label={bucket.name} isChecked={bucketIds.includes(bucket.id)} onChange={(isOn) => update({ bucketIds: toggle(bucketIds, bucket.id, isOn) })} />)}
          </div>
          {buckets.length === 0 && <Note>You have no buckets yet.</Note>}
        </fieldset>
        <ProductPicker products={products} selectedIds={section.productIds ?? []} emptyText="Pick products, or tick a bucket above." onChange={(productIds) => update({ productIds })} />
      </>
    );
  };

  return (
    <div className="space-y-5">
      {hasEditableTitle(id) && (
        <TextField label="Heading" placeholder={getDefaultTitle(id)} value={section.title ?? getSectionTitle(layout, id)} onChange={(title) => update({ title })} />
      )}
      {(editors[id] ?? renderAdded)()}
    </div>
  );
}

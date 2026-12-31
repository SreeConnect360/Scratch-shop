import { useState, type ReactNode } from "react";
import { useBlocker } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { AdminCard } from "@/components/layout/AdminCommon";
import type { Product } from "@/lib/data";
import { fillFromText, getDraftProblems, isPublished, matchCategory, parseMoney, type ProductDraft } from "@/lib/product-draft";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { AdminField, FIELD_CLASS, TEXTAREA_CLASS } from "../AdminField";
import { ActionButton } from "../fulfillment/shared";
import { PhotoFields } from "./PhotoFields";
import { SizeFields } from "./SizeFields";

interface ProductEditorProps {
  /** One product, or every row of an imported sheet. */
  initialDrafts: ProductDraft[];
  categories: string[];
  onSave: (draft: ProductDraft, isLive: boolean) => Promise<void>;
  onClose: () => void;
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <AdminCard className="space-y-4">
      <h3 className="font-serif text-lg text-foreground">{title}</h3>
      {children}
    </AdminCard>
  );
}

/** Fields the care text and the search result are written from. */
const DESCRIBING = new Set<keyof ProductDraft>(["name", "description", "color", "fabric", "type", "category"]);

const hasProblems = (draft: ProductDraft) => Object.keys(getDraftProblems(draft)).length > 0;

export function ProductEditor({ initialDrafts, categories, onSave, onClose }: ProductEditorProps) {
  const [drafts, setDrafts] = useState(initialDrafts);
  const [activeKey, setActiveKey] = useState(initialDrafts[0].key);
  const [isLive, setIsLive] = useState(initialDrafts[0].source ? isPublished(initialDrafts[0].source) : true);
  const [showProblems, setShowProblems] = useState(initialDrafts.length > 1);
  const [isSaving, setIsSaving] = useState(false);

  const draft = drafts.find(({ key }) => key === activeKey) ?? drafts[0];
  const problems = showProblems ? getDraftProblems(draft) : {};
  const isList = initialDrafts.length > 1;
  const isChanged = isList || drafts !== initialDrafts;
  const price = parseMoney(draft.price);
  const oldPrice = parseMoney(draft.oldPrice);

  useBlocker({
    shouldBlockFn: () => isChanged && !isSaving && !window.confirm("Leave without saving this product?"),
    enableBeforeUnload: isChanged,
  });

  const update = (patch: Partial<ProductDraft>) =>
    setDrafts((current) => current.map((entry) => (entry.key === draft.key ? { ...entry, ...patch } : entry)));
  /** The title and description fill the empty boxes below them, and keep what they filled up to date. */
  const describe = (patch: Partial<ProductDraft>, isForced = false) =>
    setDrafts((current) => current.map((entry) => (entry.key === draft.key ? fillFromText(entry, { ...entry, ...patch }, categories, isForced) : entry)));
  const bind = (field: "name" | "brand" | "description" | "category" | "price" | "oldPrice" | "color" | "fabric" | "type" | "badge" | "sku" | "storyTitle" | "story" | "details" | "seoTitle" | "seoDescription") => ({
    value: draft[field],
    onChange: (event: { target: { value: string } }) => (DESCRIBING.has(field) ? describe : update)({ [field]: event.target.value }),
  });

  const handleClose = () => {
    if (!isChanged || window.confirm("Leave without saving this product?")) onClose();
  };

  const handleSave = async () => {
    setShowProblems(true);
    const unfinished = drafts.find(hasProblems);
    if (unfinished) {
      setActiveKey(unfinished.key);
      toast.error(isList ? `"${unfinished.name}" still needs some details.` : "Some details are missing. They are marked in red.");
      return;
    }
    setIsSaving(true);
    let left = drafts;
    try {
      for (const entry of drafts) {
        await onSave(entry, isLive);
        left = left.filter(({ key }) => key !== entry.key);
      }
      toast.success(isList ? `${drafts.length} products saved.` : `"${draft.name.trim()}" saved${isLive ? " and shown in the shop" : ", hidden from the shop"}.`);
      onClose();
    } catch (error) {
      // Saved rows leave the list, so saving again does not create them twice.
      setDrafts(left);
      setActiveKey(left[0].key);
      toast.error(error instanceof Error ? error.message : "The product was not saved. Please try again.", { duration: 10_000 });
      setIsSaving(false);
    }
  };

  return (
    <form
      noValidate
      className="space-y-6"
      onSubmit={(event) => {
        event.preventDefault();
        void handleSave();
      }}
    >
      <div className="sticky top-15 z-20 -mx-2 flex flex-wrap items-center gap-3 bg-background/95 px-2 py-3 lg:top-0">
        <button type="button" onClick={handleClose} className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> All products
        </button>
        <h2 className="min-w-0 flex-1 truncate font-serif text-xl text-foreground">
          {isList ? `${drafts.length} imported products` : draft.source ? draft.name || draft.source.name : "New product"}
        </h2>
        <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm text-foreground">
          <input type="checkbox" checked={isLive} onChange={(event) => setIsLive(event.target.checked)} className="h-5 w-5 accent-accent" />
          Show in the shop
        </label>
        <ActionButton type="submit" variant="accent" isBusy={isSaving}>{isSaving ? "Saving…" : isList ? "Save all" : "Save product"}</ActionButton>
      </div>

      {isList && (
        <nav aria-label="Imported products" className="flex gap-2 overflow-x-auto pb-1">
          {drafts.map((entry) => (
            <button
              key={entry.key}
              type="button"
              onClick={() => setActiveKey(entry.key)}
              aria-current={entry.key === draft.key ? "true" : undefined}
              className={cn("min-h-11 shrink-0 cursor-pointer rounded-lg border px-4 text-left text-sm", entry.key === draft.key ? "border-accent text-foreground" : "border-border-subtle text-muted-foreground")}
            >
              {entry.name || "Unnamed"} <span className={hasProblems(entry) ? "text-rose-500" : "text-emerald-500"}>· {hasProblems(entry) ? "needs details" : "ready"}</span>
            </button>
          ))}
        </nav>
      )}

      <div key={draft.key} className="grid gap-6 xl:grid-cols-[3fr_2fr] xl:items-start">
        <div className="space-y-6">
          <Group title="The product">
            <AdminField label="Name" error={problems.name}><input className={FIELD_CLASS} aria-invalid={Boolean(problems.name)} {...bind("name")} /></AdminField>
            <AdminField label="Description" hint="Shown under the name on the product page. Colour, fabric, category, care and the search result are filled in from the name and this text."><textarea rows={4} className={TEXTAREA_CLASS} {...bind("description")} /></AdminField>
            <div className="grid gap-4 sm:grid-cols-2">
              <AdminField label="Category" hint="Pick one from the list, or type a new one." error={problems.category}>
                <input className={FIELD_CLASS} list="product-categories" aria-invalid={Boolean(problems.category)} {...bind("category")} onBlur={() => update({ category: matchCategory(draft.category, categories) })} />
                <datalist id="product-categories">{categories.map((category) => <option key={category} value={category} />)}</datalist>
              </AdminField>
              <AdminField label="For">
                <select className={FIELD_CLASS} value={draft.gender} onChange={(event) => describe({ gender: event.target.value as Product["gender"] })}>
                  <option>Women</option><option>Men</option><option>Unisex</option>
                </select>
              </AdminField>
            </div>
          </Group>
          <Group title="Photos"><PhotoFields photos={draft.photos} error={problems.photos} onChange={(photos) => update({ photos })} /></Group>
        </div>

        <div className="space-y-6">
          <Group title="Price">
            <div className="grid gap-4 sm:grid-cols-2">
              <AdminField label="Selling price (₹)" error={problems.price}><input inputMode="decimal" className={`${FIELD_CLASS} tabular-nums`} aria-invalid={Boolean(problems.price)} {...bind("price")} /></AdminField>
              <AdminField label="Old price (₹)" hint="Only for a discount." error={problems.oldPrice}><input inputMode="decimal" className={`${FIELD_CLASS} tabular-nums`} aria-invalid={Boolean(problems.oldPrice)} {...bind("oldPrice")} /></AdminField>
            </div>
            {price > 0 && oldPrice > price && <p className="text-sm text-muted-foreground">Shoppers see {Math.round(((oldPrice - price) / oldPrice) * 100)}% off.</p>}
            <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm text-foreground">
              <input type="checkbox" checked={draft.showCardDiscount} onChange={(event) => update({ showCardDiscount: event.target.checked })} className="mt-0.5 h-5 w-5 shrink-0 accent-accent" />
              <span>
                Show the discount on product cards
                <span className="block text-xs text-muted-foreground">The ↓% beside the price in lists. The product page always shows the discount.</span>
              </span>
            </label>
          </Group>
          <Group title="Sizes and stock"><SizeFields sizes={draft.sizes} error={problems.sizes} onChange={(sizes) => update({ sizes })} /></Group>
          <Group title="Material and colour">
            <div className="grid gap-4 sm:grid-cols-2">
              <AdminField label="Fabric"><input className={FIELD_CLASS} {...bind("fabric")} /></AdminField>
              <AdminField label="Colour"><input className={FIELD_CLASS} {...bind("color")} /></AdminField>
            </div>
          </Group>
          <Group title="Payment">
            <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 text-sm text-foreground">
              <span>
                Cash on delivery
                <span className="block text-xs text-muted-foreground">Shown at checkout when every piece in the bag allows it.</span>
              </span>
              <Switch checked={draft.codEnabled} onCheckedChange={(codEnabled) => update({ codEnabled })} />
            </label>
          </Group>
          <details className="liquid-glass p-6">
            <summary className="cursor-pointer font-serif text-lg text-foreground">More details <span className="font-sans text-sm text-muted-foreground">(optional)</span></summary>
            <div className="mt-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <AdminField label="Brand"><input className={FIELD_CLASS} {...bind("brand")} /></AdminField>
                <AdminField label="Badge on the photo" hint="For example: New, Limited"><input className={FIELD_CLASS} {...bind("badge")} /></AdminField>
                <AdminField label="Product type" hint="Coupons can be limited to a type."><input className={FIELD_CLASS} {...bind("type")} /></AdminField>
                <AdminField label="Product code (SKU)"><input className={FIELD_CLASS} {...bind("sku")} /></AdminField>
              </div>
              <AdminField label="Story heading"><input className={FIELD_CLASS} {...bind("storyTitle")} /></AdminField>
              <AdminField label="Story"><textarea rows={3} className={TEXTAREA_CLASS} {...bind("story")} /></AdminField>
              <AdminField label="Care and specifications" hint="Write *#Heading#* for a section, **Text** for a subheading and *Label : value* for each line.">
                <textarea rows={6} className={TEXTAREA_CLASS} placeholder={"*#Care#*\n*Wash : Cold, inside out*"} {...bind("details")} />
              </AdminField>
              <ActionButton onClick={() => describe({}, true)}>Write care and search texts again</ActionButton>
              <AdminField label="Title in search results"><input className={FIELD_CLASS} {...bind("seoTitle")} /></AdminField>
              <AdminField label="Description in search results"><textarea rows={2} className={TEXTAREA_CLASS} {...bind("seoDescription")} /></AdminField>
            </div>
          </details>
        </div>
      </div>
    </form>
  );
}

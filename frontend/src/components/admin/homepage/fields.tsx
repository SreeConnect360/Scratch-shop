import { useId } from "react";
import { ImageFocalAdjuster } from "@/components/admin/ImageFocalAdjuster";
import type { Bucket } from "@/lib/supabase-buckets";
import { AdminField, FIELD_CLASS } from "../AdminField";

/** The layout is free-form JSON, so a section's fields are only known by name. */
export type Section = Record<string, any>;
export type UpdateSection = (patch: Section) => void;

interface TextFieldProps {
  label: string;
  hint?: string;
  value: unknown;
  placeholder?: string;
  type?: "text" | "url" | "date" | "datetime-local" | "email" | "tel" | "number";
  onChange: (value: string) => void;
}

export function TextField({ label, hint, value, placeholder, type = "text", onChange }: TextFieldProps) {
  return (
    <AdminField label={label} hint={hint}>
      <input type={type} className={FIELD_CLASS} value={String(value ?? "")} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
    </AdminField>
  );
}

interface LinkFieldProps {
  label?: string;
  value: unknown;
  buckets: Bucket[];
  onChange: (value: string) => void;
}

const PAGES = [
  { href: "/categories", label: "All products" },
  { href: "/new-arrivals", label: "New arrivals" },
  { href: "/trending", label: "Trending" },
  { href: "/collections", label: "All collections" },
];

/** Offers the shop's own pages, so nobody has to remember an address. */
export function LinkField({ label = "Opens", value, buckets, onChange }: LinkFieldProps) {
  const listId = useId();
  return (
    <AdminField label={label} hint="Pick a page from the list, or paste any link.">
      <input className={FIELD_CLASS} list={listId} value={String(value ?? "")} placeholder="/categories" onChange={(event) => onChange(event.target.value.trim())} />
      <datalist id={listId}>
        {PAGES.map((page) => <option key={page.href} value={page.href}>{page.label}</option>)}
        {buckets.map((bucket) => <option key={bucket.id} value={`/categories?bucketId=${bucket.id}`}>{bucket.name}</option>)}
      </datalist>
    </AdminField>
  );
}

interface PictureFieldProps {
  label: string;
  hint?: string;
  field: string;
  section: Section;
  shape: string;
  onChange: UpdateSection;
}

/** An image link with a preview the owner can drag to choose which part stays in view. */
export function PictureField({ label, hint, field, section, shape, onChange }: PictureFieldProps) {
  return (
    <div className="space-y-3">
      <TextField label={label} hint={hint} type="url" value={section[field]} placeholder="https://" onChange={(value) => onChange({ [field]: value.trim() })} />
      {section[field] && (
        <ImageFocalAdjuster
          imageUrl={section[field]}
          focalX={section.focalX ?? 50}
          focalY={section.focalY ?? 50}
          scale={section.scale ?? 1}
          aspectRatioClass={shape}
          onChange={onChange}
        />
      )}
    </div>
  );
}

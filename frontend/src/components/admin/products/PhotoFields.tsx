import { useState } from "react";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { toast } from "sonner";
import { addPhotoLinks, moveItem } from "@/lib/product-draft";
import { AdminField, FIELD_CLASS, ICON_BUTTON_CLASS } from "../AdminField";
import { ActionButton } from "../fulfillment/shared";

interface PhotoFieldsProps {
  photos: string[];
  error?: string;
  onChange: (photos: string[]) => void;
}

export function PhotoFields({ photos, error, onChange }: PhotoFieldsProps) {
  const [links, setLinks] = useState("");

  const handleAdd = () => {
    const next = addPhotoLinks(photos, links);
    if (next.length === photos.length) {
      toast.error("Paste a full image link that is not in the list yet. It starts with https://");
      return;
    }
    onChange(next);
    setLinks("");
  };

  return (
    <div className="space-y-4">
      {photos.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {photos.map((photo, index) => (
            <li key={photo} className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
              <div className="relative">
                <img src={photo} alt={`Photo ${index + 1}`} className="aspect-[3/4] w-full object-cover" />
                {index === 0 && <span className="absolute left-2 top-2 rounded-full bg-background/90 px-2.5 py-1 text-xs text-foreground">Main photo</span>}
              </div>
              <div className="flex justify-between">
                <button type="button" className={ICON_BUTTON_CLASS} disabled={index === 0} aria-label={`Move photo ${index + 1} earlier`} onClick={() => onChange(moveItem(photos, index, index - 1))}>
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <button type="button" className={ICON_BUTTON_CLASS} aria-label={`Remove photo ${index + 1}`} onClick={() => onChange(photos.filter((other) => other !== photo))}>
                  <X className="h-4 w-4" />
                </button>
                <button type="button" className={ICON_BUTTON_CLASS} disabled={index === photos.length - 1} aria-label={`Move photo ${index + 1} later`} onClick={() => onChange(moveItem(photos, index, index + 1))}>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1 basis-64">
          <AdminField label="Add photos by link" hint="Paste one or more image links. The first photo is the one shoppers see first." error={error}>
            <input
              className={FIELD_CLASS}
              value={links}
              placeholder="https://"
              aria-invalid={Boolean(error)}
              onChange={(event) => setLinks(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                event.preventDefault();
                handleAdd();
              }}
            />
          </AdminField>
        </div>
        <div className="pt-6.5"><ActionButton onClick={handleAdd} disabled={!links.trim()}>Add</ActionButton></div>
      </div>
    </div>
  );
}

import { useState } from "react";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { moveItem } from "@/lib/product-draft";
import type { Bucket } from "@/lib/supabase-buckets";
import { ICON_BUTTON_CLASS } from "../AdminField";
import { ActionButton } from "../fulfillment/shared";
import { LinkField, PictureField, TextField, type Section } from "./fields";

interface CategoryTileFieldsProps {
  tiles: Section[];
  buckets: Bucket[];
  onChange: (tiles: Section[]) => void;
}

export function CategoryTileFields({ tiles, buckets, onChange }: CategoryTileFieldsProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const update = (id: string, patch: Section) => onChange(tiles.map((tile) => (tile.id === id ? { ...tile, ...patch } : tile)));

  return (
    <div className="space-y-3">
      <h4 className="text-sm font-medium text-foreground">Tiles <span className="font-normal text-muted-foreground">The first one is the largest.</span></h4>
      <ul className="divide-y divide-border-subtle border-y border-border-subtle">
        {tiles.map((tile, index) => (
          <li key={tile.id} className="py-2">
            <div className="flex items-center gap-1">
              <button type="button" aria-expanded={openId === tile.id} onClick={() => setOpenId(openId === tile.id ? null : tile.id)} className="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 text-left">
                {tile.image ? <img src={tile.image} alt="" className="h-14 w-11 rounded object-cover" /> : <span className="h-14 w-11 rounded bg-surface-3" />}
                <span className="truncate text-sm text-foreground">{tile.name || "New tile"}</span>
              </button>
              <button type="button" className={ICON_BUTTON_CLASS} disabled={index === 0} aria-label={`Move ${tile.name} up`} onClick={() => onChange(moveItem(tiles, index, index - 1))}><ArrowUp className="h-4 w-4" /></button>
              <button type="button" className={ICON_BUTTON_CLASS} disabled={index === tiles.length - 1} aria-label={`Move ${tile.name} down`} onClick={() => onChange(moveItem(tiles, index, index + 1))}><ArrowDown className="h-4 w-4" /></button>
              <button type="button" className={ICON_BUTTON_CLASS} aria-label={`Remove ${tile.name}`} onClick={() => onChange(tiles.filter(({ id }) => id !== tile.id))}><Trash2 className="h-4 w-4" /></button>
            </div>
            {openId === tile.id && (
              <div className="space-y-4 py-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField label="Name" value={tile.name} onChange={(name) => update(tile.id, { name })} />
                  <LinkField value={tile.redirectUrl} buckets={buckets} onChange={(redirectUrl) => update(tile.id, { redirectUrl })} />
                </div>
                <div className="max-w-sm"><PictureField label="Photo" field="image" section={tile} shape="aspect-[4/5]" onChange={(patch) => update(tile.id, patch)} /></div>
              </div>
            )}
          </li>
        ))}
      </ul>
      <ActionButton onClick={() => { const id = `cat-${Date.now()}`; onChange([...tiles, { id, name: "", image: "", redirectUrl: "/categories" }]); setOpenId(id); }}>Add tile</ActionButton>
    </div>
  );
}

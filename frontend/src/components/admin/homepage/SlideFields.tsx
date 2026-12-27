import { useState } from "react";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { hasPicture, isWithinSchedule } from "@/lib/homepage-content";
import { moveItem } from "@/lib/product-draft";
import type { Bucket } from "@/lib/supabase-buckets";
import { cn } from "@/lib/utils";
import { AdminField, FIELD_CLASS, ICON_BUTTON_CLASS } from "../AdminField";
import { ActionButton } from "../fulfillment/shared";
import { LinkField, PictureField, TextField, type Section } from "./fields";

interface SlideFieldsProps {
  slides: Section[];
  buckets: Bucket[];
  shape: string;
  /** The main banner can react to a click anywhere or only on its button. */
  hasClickArea?: boolean;
  onChange: (slides: Section[]) => void;
}

function describeSlide(slide: Section): { text: string; isShown: boolean } {
  if (!hasPicture(slide)) return { text: "Add a photo to show it", isShown: false };
  if (isWithinSchedule(slide)) return { text: "Showing", isShown: true };
  const startsLater = slide.scheduleStart && new Date(slide.scheduleStart).getTime() > Date.now();
  return { text: startsLater ? "Scheduled" : "Ended", isShown: false };
}

const toDay = (value: unknown): string => String(value ?? "").slice(0, 10);

export function SlideFields({ slides, buckets, shape, hasClickArea = false, onChange }: SlideFieldsProps) {
  const [openIndex, setOpenIndex] = useState(0);
  const slide = slides[openIndex];
  const update = (patch: Section) => onChange(slides.map((entry, index) => (index === openIndex ? { ...entry, ...patch } : entry)));
  const move = (to: number) => {
    onChange(moveItem(slides, openIndex, to));
    setOpenIndex(to);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        {slides.map((entry, index) => {
          const { text, isShown } = describeSlide(entry);
          const picture = entry.desktopImage || entry.mobileImage;
          return (
            <button
              key={entry.id ?? index}
              type="button"
              aria-pressed={index === openIndex}
              onClick={() => setOpenIndex(index)}
              className={cn("flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border p-2 pr-4 text-left", index === openIndex ? "border-accent" : "border-border-subtle hover:border-foreground/30")}
            >
              {picture ? <img src={picture} alt="" className="h-10 w-14 rounded object-cover" /> : <span className="h-10 w-14 rounded bg-surface-3" />}
              <span>
                <span className="block max-w-40 truncate text-sm text-foreground">{entry.title || `Slide ${index + 1}`}</span>
                <span className={cn("block text-xs", isShown ? "text-emerald-500" : "text-muted-foreground")}>{text}</span>
              </span>
            </button>
          );
        })}
        <ActionButton onClick={() => { onChange([...slides, { id: `slide-${Date.now()}` }]); setOpenIndex(slides.length); }}>Add slide</ActionButton>
      </div>

      {slide && (
        <div key={slide.id ?? openIndex} className="space-y-4 border-t border-border-subtle pt-5">
          <PictureField label="Photo" field="desktopImage" section={slide} shape={shape} onChange={update} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Heading" value={slide.title} onChange={(title) => update({ title })} />
            <TextField label="Small text" value={slide.subtitle} onChange={(subtitle) => update({ subtitle })} />
            <TextField label="Button" hint="Leave empty for no button." value={slide.buttonText} onChange={(buttonText) => update({ buttonText })} />
            <LinkField value={slide.redirectUrl} buckets={buckets} onChange={(redirectUrl) => update({ redirectUrl })} />
            <TextField label="First day" hint="Leave empty to show it now." type="date" value={toDay(slide.scheduleStart)} onChange={(scheduleStart) => update({ scheduleStart })} />
            <TextField label="Last day" hint="Leave empty for no end." type="date" value={toDay(slide.scheduleEnd || slide.expiryDate)} onChange={(scheduleEnd) => update({ scheduleEnd, expiryDate: "", expiryTime: "" })} />
            <TextField label="Phone photo" hint="Optional. A taller photo for phones." type="url" placeholder="https://" value={slide.mobileImage} onChange={(mobileImage) => update({ mobileImage: mobileImage.trim() })} />
            <TextField label="Video" hint="Optional. Plays instead of the photo." type="url" placeholder="https://" value={slide.videoUrl} onChange={(videoUrl) => update({ videoUrl: videoUrl.trim() })} />
            {hasClickArea && (
              <AdminField label="Shoppers can click">
                <select className={FIELD_CLASS} value={slide.clickTarget === "banner" || !slide.buttonText ? "banner" : "button"} onChange={(event) => update({ clickTarget: event.target.value })}>
                  <option value="banner">Anywhere on the banner</option>
                  <option value="button" disabled={!slide.buttonText}>Only the button</option>
                </select>
              </AdminField>
            )}
            {hasClickArea && (
              <AdminField label="The link opens in">
                <select className={FIELD_CLASS} value={slide.openIn || "sameTab"} onChange={(event) => update({ openIn: event.target.value })}>
                  <option value="sameTab">The same tab</option>
                  <option value="newTab">A new tab</option>
                </select>
              </AdminField>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button type="button" className={ICON_BUTTON_CLASS} disabled={openIndex === 0} aria-label="Move this slide earlier" onClick={() => move(openIndex - 1)}><ArrowUp className="h-4 w-4" /></button>
            <button type="button" className={ICON_BUTTON_CLASS} disabled={openIndex === slides.length - 1} aria-label="Move this slide later" onClick={() => move(openIndex + 1)}><ArrowDown className="h-4 w-4" /></button>
            <button type="button" className={ICON_BUTTON_CLASS} aria-label="Remove this slide" onClick={() => { onChange(slides.filter((_, index) => index !== openIndex)); setOpenIndex(Math.max(0, openIndex - 1)); }}><Trash2 className="h-4 w-4" /></button>
          </div>
        </div>
      )}
    </div>
  );
}

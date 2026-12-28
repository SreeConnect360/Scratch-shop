import { CustomerPhoto } from "@/components/shop/CustomerPhoto";
import { useId, useState } from "react";
import { Loader2, Plus, X } from "@/components/icons";
import { MAX_PHOTOS, shrinkPhoto } from "@/lib/photo-upload";

interface PhotoPickerProps {
  photos: string[];
  onChange: (photos: string[]) => void;
}

export function PhotoPicker({ photos, onChange }: PhotoPickerProps) {
  const inputId = useId();
  const [isReading, setIsReading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const add = async (files: File[]) => {
    const room = MAX_PHOTOS - photos.length;
    setIsReading(true);
    try {
      const added = await Promise.all(files.slice(0, room).map(shrinkPhoto));
      onChange([...photos, ...added]);
      setProblem(files.length > room ? `You can add up to ${MAX_PHOTOS} photos.` : null);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "The photo could not be added.");
    } finally {
      setIsReading(false);
    }
  };

  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold text-foreground">Photos <span className="font-normal text-muted-foreground">(optional, up to {MAX_PHOTOS})</span></p>
      <div className="flex flex-wrap gap-3">
        {photos.map((photo, index) => (
          <div key={photo} className="relative">
            <CustomerPhoto photo={photo} alt={`Photo ${index + 1} you added`} className="h-20 w-20 rounded-xl border border-foreground/10 object-cover" />
            <button
              type="button"
              aria-label={`Remove photo ${index + 1}`}
              onClick={() => onChange(photos.filter((other) => other !== photo))}
              className="absolute -right-2 -top-2 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-foreground text-background"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
        {photos.length < MAX_PHOTOS && (
          <label htmlFor={inputId} className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-foreground/30 text-xs font-medium text-muted-foreground hover:border-accent hover:text-accent">
            {isReading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Plus className="h-5 w-5" />}
            Add
            <input
              id={inputId}
              type="file"
              accept="image/*"
              multiple
              disabled={isReading}
              className="sr-only"
              onChange={(event) => {
                const files = [...(event.target.files ?? [])];
                event.target.value = "";
                if (files.length > 0) void add(files);
              }}
            />
          </label>
        )}
      </div>
      {problem && <p role="alert" className="text-sm text-rose-500">{problem}</p>}
    </div>
  );
}

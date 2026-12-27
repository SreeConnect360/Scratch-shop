import { useState } from "react";
import { formatMoment, type TrackingEvent } from "@/lib/my-orders";
import { cn } from "@/lib/utils";

const SHOWN_FIRST = 4;

/** Every step of the parcel, newest on top. */
export function TrackingList({ events }: { events: TrackingEvent[] }) {
  const [isOpen, setIsOpen] = useState(false);
  const shown = isOpen ? events : events.slice(0, SHOWN_FIRST);
  return (
    <div>
      <ol className="space-y-0">
        {shown.map((event, index) => (
          <li key={`${event.at}-${event.title}-${index}`} className="relative flex gap-4 pb-5 last:pb-0">
            {index < shown.length - 1 && <span aria-hidden="true" className="absolute bottom-0 left-[5px] top-4 w-0.5 bg-foreground/15" />}
            <span aria-hidden="true" className={cn("relative mt-1.5 h-3 w-3 shrink-0 rounded-full", index === 0 ? "bg-accent ring-4 ring-accent/20" : "bg-foreground/30")} />
            <div className="min-w-0">
              <p className={cn("text-sm text-foreground", index === 0 && "font-bold")}>{event.title}</p>
              <p className="text-[13px] text-muted-foreground">{[event.place, formatMoment(event.at)].filter(Boolean).join(" · ")}</p>
            </div>
          </li>
        ))}
      </ol>
      {events.length > SHOWN_FIRST && (
        <button type="button" onClick={() => setIsOpen(!isOpen)} className="mt-3 min-h-11 cursor-pointer text-sm font-semibold text-accent hover:underline">
          {isOpen ? "Show less" : `Show all ${events.length} updates`}
        </button>
      )}
    </div>
  );
}

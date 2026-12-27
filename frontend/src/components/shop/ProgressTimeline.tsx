import { Check } from "@/components/icons";
import type { CustomerTimeline } from "@/lib/customer-timeline";

interface ProgressTimelineProps {
  timeline: CustomerTimeline;
  label: string;
}

export function ProgressTimeline({ timeline, label }: ProgressTimelineProps) {
  const { steps, current, notice } = timeline;
  if (notice) return <p className="py-2 text-sm text-foreground">{notice}</p>;

  return (
    <ol aria-label={label} className="relative flex items-start justify-between py-2">
      <span aria-hidden="true" className="absolute inset-x-0 top-[18px] h-1 rounded-full bg-black/10 dark:bg-white/10" />
      <span
        aria-hidden="true"
        className="motion-fill absolute left-0 top-[18px] h-1 rounded-full bg-accent"
        style={{ width: `${(current / (steps.length - 1)) * 100}%` }}
      />
      {steps.map((step, index) => {
        const isReached = index <= current;
        return (
          <li key={step} aria-current={index === current ? "step" : undefined} className="relative flex flex-1 flex-col items-center gap-2 first:items-start last:items-end">
            <span
              style={{ animationDelay: `${120 + index * 70}ms` }}
              className={`flex h-6 w-6 items-center justify-center rounded-full border-2 text-[10px] ${
                isReached
                  ? "motion-pop border-accent bg-accent text-white"
                  : "border-black/20 bg-white text-muted-foreground dark:border-white/20 dark:bg-zinc-950"
              }`}
            >
              {isReached ? <Check aria-hidden="true" className="h-3.5 w-3.5 stroke-[3]" /> : index + 1}
            </span>
            <span className={`max-w-[72px] text-center text-[10px] font-semibold leading-tight ${isReached ? "text-foreground" : "text-muted-foreground"}`}>
              {step}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

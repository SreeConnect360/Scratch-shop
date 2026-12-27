import { CreditCard, Headphones, RotateCcw, Truck } from "lucide-react";

const PROMISES = [
  { icon: Truck, title: "Free shipping", text: "On every order" },
  { icon: RotateCcw, title: "7-day returns", text: "Changed your mind? Send it back" },
  { icon: CreditCard, title: "Secure payment", text: "UPI, cards and netbanking" },
  { icon: Headphones, title: "Here to help", text: "Styling and order support" },
];

/** The four things shoppers check before they buy. */
export function ServiceStrip() {
  return (
    <ul className="grid grid-cols-2 gap-px! overflow-hidden rounded-3xl border border-border-subtle bg-border-subtle lg:grid-cols-4">
      {PROMISES.map(({ icon: Icon, title, text }) => (
        <li key={title} className="flex items-center gap-3 bg-background px-4 py-3.5 sm:px-6 sm:py-4">
          <Icon size={20} strokeWidth={1.6} aria-hidden="true" className="shrink-0 text-accent" />
          <span className="min-w-0">
            <span className="block text-sm font-semibold">{title}</span>
            <span className="hidden text-xs text-muted-foreground sm:block">{text}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

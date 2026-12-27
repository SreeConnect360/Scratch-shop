import { Link } from "@tanstack/react-router";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { AdminCard } from "@/components/layout/AdminCommon";
import type { AttentionItem } from "@/lib/admin-attention";

export function AttentionPanel({ items }: { items: AttentionItem[] }) {
  return (
    <section aria-labelledby="attention-title">
      <AdminCard className="space-y-4">
        <h2 id="attention-title" className="font-serif text-2xl">Needs attention</h2>
        {items.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
            All clear. New orders, returns and stock problems appear here.
          </p>
        ) : (
          <ul className="motion-stagger grid gap-x-10 lg:grid-cols-2">
            {items.map((item) => (
              <li key={item.id} className="border-t border-border-subtle">
                <Link
                  to="/admin"
                  search={item.search as never}
                  className="group -mx-3 flex min-h-16 items-center gap-4 rounded-xl px-3 py-3 transition-colors hover:bg-foreground/5 focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <span className="min-w-10 text-right font-serif text-3xl leading-none text-accent tabular-nums">{item.count}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-foreground">{item.label}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{item.hint}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-accent">
                    <span className="max-sm:sr-only">{item.action}</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden="true" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </AdminCard>
    </section>
  );
}

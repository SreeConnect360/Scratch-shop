import { useMemo, useState } from "react";
import { AdminCard, StatusChip } from "@/components/layout/AdminCommon";
import type { ReturnRequest } from "@/lib/portal-state";
import type { AdminOrder, SavedRecord } from "@/lib/fulfillment";
import { RETURN_STAGES, formatRupees, formatWhen, getReturnStage, getStatusTone, isPickupMissing, type ReturnStage } from "./fulfillment-view";
import { ReturnDetailsDialog } from "./ReturnDetailsDialog";
import { ActionButton, SearchBox, StageTabs } from "./shared";

interface ReturnsPanelProps {
  /** Stage named in the address, when a link asks for one. */
  initialStage?: string;
  returns: ReturnRequest[];
  orders: AdminOrder[];
  onSaved: (saved: SavedRecord) => void;
}

const NEXT_STEP: Record<ReturnStage, string> = { review: "Review", collect: "Update", refund: "Refund", done: "Details" };

export function ReturnsPanel({ initialStage, returns, orders, onSaved }: ReturnsPanelProps) {
  const [stage, setStage] = useState<ReturnStage>(RETURN_STAGES.find(({ id }) => id === initialStage)?.id ?? "review");
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  const byStage = useMemo(() => {
    const groups: Record<ReturnStage, ReturnRequest[]> = { review: [], collect: [], refund: [], done: [] };
    [...returns]
      .sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime())
      .forEach((request) => groups[getReturnStage(request)].push(request));
    return groups;
  }, [returns]);

  const query = search.trim().toLowerCase();
  const visible = query
    ? returns.filter((request) => [request.id, request.orderId, request.customerName, request.productName, request.returnAwb].some((value) => value?.toLowerCase().includes(query)))
    : byStage[stage];
  const current = RETURN_STAGES.find((item) => item.id === stage) ?? RETURN_STAGES[0];
  const counts = Object.fromEntries(RETURN_STAGES.map(({ id }) => [id, byStage[id].length])) as Record<ReturnStage, number>;
  const openRequest = returns.find((request) => request.id === openId);

  return (
    <AdminCard className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-serif text-2xl">Returns and refunds</h2>
        <SearchBox label="Search return, order or customer" value={search} onChange={setSearch} />
      </div>

      <StageTabs label="Return stages" stages={RETURN_STAGES} counts={counts} active={stage} onSelect={(id) => { setStage(id); setSearch(""); }} />
      <p className="text-sm text-muted-foreground">{query ? `${visible.length} found in all stages` : current.hint}</p>

      {visible.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">{query ? "No return matches that search." : current.empty}</p>
      ) : (
        <ul className="divide-y divide-border-subtle">
          {visible.map((request) => (
            <li key={request.id} className="grid items-center gap-x-6 gap-y-3 py-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_auto]">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">{request.customerName} · {request.productName}</p>
                <p className="mt-1 truncate text-xs text-muted-foreground">{request.reason} · order {request.orderId} · {formatWhen(request.createdAt)}</p>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-sm tabular-nums">{formatRupees(request.refundAmount)}</span>
                <StatusChip status={request.status} tone={getStatusTone(request.status)} />
                {isPickupMissing(request) && <span className="w-full text-xs text-amber-500">Not in Shiprocket yet</span>}
              </div>
              <div className="sm:justify-self-end">
                <ActionButton variant={getReturnStage(request) === "done" ? "ghost" : "accent"} onClick={() => setOpenId(request.id)}>{NEXT_STEP[getReturnStage(request)]}</ActionButton>
              </div>
            </li>
          ))}
        </ul>
      )}

      {openRequest && (
        <ReturnDetailsDialog key={openRequest.id} request={openRequest} order={orders.find((order) => order.id === openRequest.orderId)} onClose={() => setOpenId(null)} onSaved={onSaved} />
      )}
    </AdminCard>
  );
}

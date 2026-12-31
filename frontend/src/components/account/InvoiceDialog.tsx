import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Download } from "@/components/icons";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { downloadInvoice, loadInvoicePage } from "@/lib/documents";
import { cn } from "@/lib/utils";
import { DIALOG, PRIMARY, SECONDARY } from "./styles";

const PAPER_WIDTH = 800;
const PAPER_HEIGHT = 1040;

/** The invoice as it will be printed, with a button that saves it as a PDF. */
export function InvoiceDialog({ orderId, onClose }: { orderId: string; onClose: () => void }) {
  const [page, setPage] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isOpen = true;
    setProblem("");
    loadInvoicePage(orderId).then(
      (html) => isOpen && setPage(html),
      (error) => isOpen && setProblem(error instanceof Error ? error.message : "The invoice could not be loaded."),
    );
    return () => { isOpen = false; };
  }, [orderId, attempt]);

  const save = async () => {
    setIsSaving(true);
    try {
      await downloadInvoice(orderId);
      toast.success("The invoice was downloaded.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The invoice could not be downloaded.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className={cn(DIALOG, "flex flex-col gap-4 sm:max-w-3xl")}>
        <div>
          <DialogTitle className="font-serif text-xl">Invoice</DialogTitle>
          <DialogDescription className="mt-1 text-sm">Order {orderId}</DialogDescription>
        </div>
        {problem ? (
          <div role="alert" className="space-y-4 py-8 text-center text-sm">
            <p>{problem}</p>
            <button type="button" onClick={() => setAttempt((count) => count + 1)} className={SECONDARY}>Try again</button>
          </div>
        ) : (
          <Paper html={page} />
        )}
        <button type="button" onClick={() => void save()} disabled={!page || isSaving} className={cn(PRIMARY, "w-full")}>
          <Download className="h-4 w-4" /> {isSaving ? "Downloading" : "Download PDF"}
        </button>
      </DialogContent>
    </Dialog>
  );
}

/** Keeps the proportions of the paper on every screen. Scripts are off inside. */
function Paper({ html }: { html: string | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  const [height, setHeight] = useState(PAPER_HEIGHT);

  useEffect(() => {
    const element = box.current;
    if (!element) return undefined;
    const watch = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / PAPER_WIDTH));
    watch.observe(element);
    return () => watch.disconnect();
  }, []);

  return (
    <div ref={box} className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-foreground/15 bg-white" aria-busy={!html}>
      <div style={{ height: height * scale }} className={cn("overflow-hidden", !html && "animate-pulse bg-foreground/10")}>
        {html && (
          <iframe
            title="Invoice"
            sandbox="allow-same-origin"
            srcDoc={html}
            onLoad={(event) => setHeight(Math.max(PAPER_HEIGHT, event.currentTarget.contentDocument?.documentElement.scrollHeight ?? 0))}
            style={{ width: PAPER_WIDTH, height, transform: `scale(${scale})`, transformOrigin: "0 0" }}
            className="block border-0"
          />
        )}
      </div>
    </div>
  );
}

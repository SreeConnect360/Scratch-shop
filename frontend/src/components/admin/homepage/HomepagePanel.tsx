import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AdminCard } from "@/components/layout/AdminCommon";
import { Switch } from "@/components/ui/switch";
import type { Product } from "@/lib/data";
import {
  addSection, getEditorSections, getMovableSections, getSectionName, isAddedSection, moveSection, normalizeHomepageLayout, removeSection,
  type HomepageLayout,
} from "@/lib/homepage-layout";
import type { ProductReview } from "@/lib/portal-state";
import type { Bucket } from "@/lib/supabase-buckets";
import { fetchAllHomepageLayoutsFromSupabase } from "@/lib/supabase-homepage";
import { cn } from "@/lib/utils";
import { ICON_BUTTON_CLASS } from "../AdminField";
import { ConfirmDialog } from "../ConfirmDialog";
import { ActionButton } from "../fulfillment/shared";
import type { Section } from "./fields";
import { SectionEditor } from "./SectionEditor";

type SaveState = "saved" | "saving" | "failed";
type Question = { kind: "revert" } | { kind: "remove"; id: string };

const ADD_BUTTON_CLASS = "flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm text-foreground transition-colors hover:bg-foreground/5";
const TYPING_PAUSE_MS = 600;
const SAVE_TEXT: Record<SaveState, string> = { saved: "Draft saved", saving: "Saving draft…", failed: "Draft not saved" };

interface HomepagePanelProps {
  products: Product[];
  buckets: Bucket[];
  reviews: ProductReview[];
  saveDraft: (layout: HomepageLayout) => Promise<boolean>;
  publish: (layout: HomepageLayout) => Promise<boolean>;
  revert: () => Promise<void>;
}

export function HomepagePanel({ products, buckets, reviews, saveDraft, publish, revert }: HomepagePanelProps) {
  const [layout, setLayout] = useState<HomepageLayout | null>(null);
  const [hasLoadFailed, setHasLoadFailed] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [activeId, setActiveId] = useState("hero");
  const [isBusy, setIsBusy] = useState(false);
  const [question, setQuestion] = useState<Question | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastSave = useRef<Promise<unknown>>(Promise.resolve());
  const editorTop = useRef<HTMLDivElement>(null);

  // Always start from the stored draft: this browser's copy could overwrite newer work.
  const load = useCallback(async () => {
    setHasLoadFailed(false);
    const { draft, published } = await fetchAllHomepageLayoutsFromSupabase();
    const saved = draft ?? published;
    if (saved) setLayout(normalizeHomepageLayout(saved));
    else setHasLoadFailed(true);
  }, []);
  useEffect(() => void load(), [load]);

  /** Saves one after another, so an older draft can never land on top of a newer one. */
  const store = (next: HomepageLayout): Promise<boolean> => {
    clearTimeout(timer.current);
    const save = lastSave.current.then(() => saveDraft(next)).catch(() => false);
    lastSave.current = save;
    void save.then((isSaved) => lastSave.current === save && setSaveState(isSaved ? "saved" : "failed"));
    return save;
  };

  const change = (next: HomepageLayout) => {
    setLayout(next);
    setSaveState("saving");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void store(next), TYPING_PAUSE_MS);
  };

  if (!layout) {
    return (
      <AdminCard className="space-y-4 text-center">
        <p role="status" className="text-sm text-muted-foreground">{hasLoadFailed ? "The saved homepage could not be loaded." : "Loading your homepage…"}</p>
        {hasLoadFailed && <ActionButton onClick={() => void load()}>Try again</ActionButton>}
      </AdminCard>
    );
  }

  const changeSection = (id: string, patch: Section) => change({ ...layout, [id]: { ...layout[id], ...patch } });
  const isOn = (id: string) => layout[id]?.enabled !== false;
  const movable = getMovableSections(layout.sectionOrder);

  const openSection = (id: string) => {
    setActiveId(id);
    if (window.matchMedia("(max-width: 1023px)").matches) editorTop.current?.scrollIntoView({ behavior: "smooth" });
  };

  const handlePreview = async () => {
    // Browsers block a tab that is opened after waiting, so it is opened first.
    const tab = window.open("", "_blank");
    setSaveState("saving");
    if (await store(layout)) {
      if (tab) tab.location.href = "/?preview=true";
      return;
    }
    tab?.close();
    toast.error("The draft could not be saved, so there is nothing new to preview.");
  };

  const handlePublish = async () => {
    setIsBusy(true);
    clearTimeout(timer.current);
    try {
      await lastSave.current;
      if (await publish(layout)) {
        setSaveState("saved");
        toast.success("Published. Shoppers see this homepage now.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The homepage was not published. Please try again.");
    } finally {
      setIsBusy(false);
    }
  };

  const handleAdd = (kind: "banner" | "products") => {
    const added = addSection(layout, kind);
    change(added.layout);
    openSection(added.id);
  };

  const handleConfirm = async () => {
    if (question?.kind === "remove") {
      change(removeSection(layout, question.id));
      setActiveId("hero");
    } else {
      setIsBusy(true);
      clearTimeout(timer.current);
      await lastSave.current;
      await revert();
      await load();
      setSaveState("saved");
      setIsBusy(false);
    }
    setQuestion(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <p role="status" className={cn("mr-auto text-sm", saveState === "failed" ? "text-rose-500" : "text-muted-foreground")}>
          {SAVE_TEXT[saveState]}{saveState === "saved" && ". Shoppers see changes after you publish."}
        </p>
        {saveState === "failed" && <ActionButton onClick={() => { setSaveState("saving"); void store(layout); }}>Try again</ActionButton>}
        <ActionButton variant="ghost" onClick={() => setQuestion({ kind: "revert" })}>Undo unpublished changes</ActionButton>
        <ActionButton onClick={() => void handlePreview()}>Preview</ActionButton>
        <ActionButton variant="accent" isBusy={isBusy} onClick={() => void handlePublish()}>{isBusy ? "Publishing…" : "Publish"}</ActionButton>
      </div>

      <div className="grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start">
        <AdminCard className="p-3! lg:sticky lg:top-20">
          <h2 className="px-2 pb-2 font-serif text-lg text-foreground">Page sections</h2>
          <ol className="lg:max-h-[calc(100svh-22rem)] lg:overflow-y-auto">
            {getEditorSections(layout.sectionOrder).filter((id) => layout[id]).map((id) => {
              const name = getSectionName(layout, id);
              return (
                <li key={id} className={cn("flex items-center rounded-lg", id === activeId && "bg-accent/10")}>
                  <button type="button" aria-current={id === activeId ? "true" : undefined} onClick={() => openSection(id)} className={cn("min-h-11 min-w-0 flex-1 cursor-pointer truncate px-2 text-left text-sm", isOn(id) ? "text-foreground" : "text-muted-foreground")}>
                    {name}{!isOn(id) && <span className="text-xs"> · off</span>}
                  </button>
                  {movable.includes(id) && (
                    <>
                      <button type="button" className={ICON_BUTTON_CLASS} disabled={movable[0] === id} aria-label={`Move ${name} up`} onClick={() => change({ ...layout, sectionOrder: moveSection(layout.sectionOrder, id, -1) })}><ArrowUp className="h-4 w-4" /></button>
                      <button type="button" className={ICON_BUTTON_CLASS} disabled={movable.at(-1) === id} aria-label={`Move ${name} down`} onClick={() => change({ ...layout, sectionOrder: moveSection(layout.sectionOrder, id, 1) })}><ArrowDown className="h-4 w-4" /></button>
                    </>
                  )}
                </li>
              );
            })}
          </ol>
          <div className="mt-3 grid grid-cols-2 border-t border-border-subtle pt-2">
            <button type="button" className={ADD_BUTTON_CLASS} aria-label="Add products section" onClick={() => handleAdd("products")}><Plus className="h-4 w-4 text-accent" />Products</button>
            <button type="button" className={ADD_BUTTON_CLASS} aria-label="Add banner section" onClick={() => handleAdd("banner")}><Plus className="h-4 w-4 text-accent" />Banner</button>
          </div>
        </AdminCard>

        <div ref={editorTop} className="scroll-mt-20">
          <AdminCard className="space-y-5">
            <div className="flex items-center gap-3">
              <h2 className="min-w-0 flex-1 truncate font-serif text-xl text-foreground">{getSectionName(layout, activeId)}</h2>
              {isAddedSection(activeId) && (
                <button type="button" className={ICON_BUTTON_CLASS} aria-label="Remove this section" title="Remove this section" onClick={() => setQuestion({ kind: "remove", id: activeId })}><Trash2 className="h-4 w-4" /></button>
              )}
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-foreground">
                Show <Switch checked={isOn(activeId)} onCheckedChange={(enabled) => changeSection(activeId, { enabled })} />
              </label>
            </div>
            <SectionEditor key={activeId} id={activeId} layout={layout} products={products} buckets={buckets} reviews={reviews} onChange={changeSection} />
          </AdminCard>
        </div>
      </div>

      {question && (
        <ConfirmDialog
          title={question.kind === "remove" ? `Remove "${getSectionName(layout, question.id)}"?` : "Undo unpublished changes?"}
          description={question.kind === "remove" ? "It leaves the draft now, and the shop when you publish." : "Your draft goes back to the homepage shoppers see now."}
          confirmLabel={question.kind === "remove" ? "Remove" : "Undo changes"}
          isBusy={isBusy}
          onConfirm={() => void handleConfirm()}
          onCancel={() => setQuestion(null)}
        />
      )}
    </div>
  );
}

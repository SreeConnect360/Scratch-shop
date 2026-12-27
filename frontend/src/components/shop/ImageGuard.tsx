import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Copy, ExternalLink } from "@/components/icons";
import { getShareAddress } from "@/lib/share-address";

interface Menu {
  x: number;
  y: number;
  /** Page the image belongs to, on this site. */
  href: string;
}

const PICTURE = "img, video, canvas";
const MENU_SIZE = { width: 200, height: 104 };
const ITEM = "flex h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-left text-sm text-foreground transition-colors hover:bg-foreground/8";

/** The page an image under the pointer leads to, or null when there is no image there. */
function findPicturePage(x: number, y: number): string | null {
  const stack = document.elementsFromPoint(x, y);
  if (stack[0]?.closest("input, textarea, select, [contenteditable='true']")) return null;
  const place = stack.findIndex((element) => element.matches(PICTURE));
  if (place === -1) return null;
  const link = stack.slice(0, place + 1).map((element) => element.closest<HTMLAnchorElement>("a[href]")).find(Boolean);
  return link?.href ?? window.location.href;
}

/**
 * Images on the shop cannot be saved, dragged or copied from the browser's menu. Asking for that menu
 * on an image offers the product's page instead, and copying a selection leaves its images out.
 */
export function ImageGuard() {
  const [menu, setMenu] = useState<Menu | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onContextMenu = (event: MouseEvent) => {
      if (box.current?.contains(event.target as Node)) return event.preventDefault();
      const href = findPicturePage(event.clientX, event.clientY);
      if (!href) return setMenu(null);
      event.preventDefault();
      setMenu({
        href,
        x: Math.max(8, Math.min(event.clientX, window.innerWidth - MENU_SIZE.width - 8)),
        y: Math.max(8, Math.min(event.clientY, window.innerHeight - MENU_SIZE.height - 8)),
      });
    };
    const onDragStart = (event: DragEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (target?.matches(PICTURE) || target?.querySelector(PICTURE)) event.preventDefault();
    };
    const onCopy = (event: ClipboardEvent) => {
      const selection = window.getSelection();
      if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return;
      if (!selection.getRangeAt(0).cloneContents().querySelector(PICTURE)) return;
      event.preventDefault();
      event.clipboardData?.setData("text/plain", selection.toString());
    };
    document.addEventListener("contextmenu", onContextMenu);
    document.addEventListener("dragstart", onDragStart);
    document.addEventListener("copy", onCopy);
    return () => {
      document.removeEventListener("contextmenu", onContextMenu);
      document.removeEventListener("dragstart", onDragStart);
      document.removeEventListener("copy", onCopy);
    };
  }, []);

  const isOpen = menu !== null;
  useEffect(() => {
    if (!isOpen) return;
    const close = () => setMenu(null);
    const onPress = (event: Event) => {
      if (!box.current?.contains(event.target as Node)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Only this menu closes, not the photo viewer underneath it.
      event.stopPropagation();
      close();
    };
    box.current?.querySelector("button")?.focus({ preventScroll: true });
    document.addEventListener("pointerdown", onPress, true);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("pointerdown", onPress, true);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", close, true);
    };
  }, [isOpen]);

  if (!menu) return null;
  const copyLink = async () => {
    setMenu(null);
    try {
      await navigator.clipboard.writeText(getShareAddress(menu.href));
      toast.success("Link copied");
    } catch {
      toast.error("Your browser did not allow copying the link.");
    }
  };

  return (
    <div
      ref={box}
      role="menu"
      style={{ left: menu.x, top: menu.y, width: MENU_SIZE.width }}
      className="pointer-events-auto fixed z-[300] rounded-xl border border-border bg-popover p-1.5 shadow-xl animate-in fade-in zoom-in-95 duration-100"
    >
      <button type="button" role="menuitem" className={ITEM} onClick={() => { window.open(menu.href, "_blank", "noopener"); setMenu(null); }}>
        <ExternalLink size={16} /> Open in new tab
      </button>
      <button type="button" role="menuitem" className={ITEM} onClick={copyLink}>
        <Copy size={16} /> Copy link
      </button>
    </div>
  );
}

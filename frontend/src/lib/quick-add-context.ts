import { createContext } from "react";

export interface QuickAdd {
  openQuickAdd: (product: any) => void;
}

/** Lives outside the routes: a route file is split when built, which would leave the page and the layout with two different contexts. */
export const QuickAddContext = createContext<QuickAdd | null>(null);

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { followBackButton, followTaps, tellApp } from "@/lib/native-app";
import { useInBrowser } from "./use-in-browser";

type Theme = "light" | "dark";
type Ctx = { theme: Theme; toggleTheme: () => void; setTheme: (t: Theme) => void };

const ThemeContext = createContext<Ctx | null>(null);
export type { Theme };
/** Holds a theme only once the shopper picks one. The older "reevibes-theme" was filled in for everybody. */
export const THEME_CHOICE_KEY = "reevibes-theme-choice";
export const DEFAULT_THEME: Theme = "light";

export function ThemeProvider({ children }: { children: ReactNode }) {
  const isInBrowser = useInBrowser();
  const [chosen, setThemeState] = useState<Theme>(() => {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem(THEME_CHOICE_KEY) as Theme | null;
      if (stored === "light" || stored === "dark") {
        return stored;
      }
    }
    return DEFAULT_THEME;
  });

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add(chosen);
    root.dataset.theme = chosen;
    // The app colours the phone's bars to match, and takes its start screen away.
    tellApp("theme", chosen);
  }, [chosen]);

  useEffect(followTaps, []);
  useEffect(followBackButton, []);

  // The server always draws the default icon; the page colours are already right before that.
  const theme = isInBrowser ? chosen : DEFAULT_THEME;
  const setTheme = (t: Theme) => {
    setThemeState(t);
    try {
      localStorage.setItem(THEME_CHOICE_KEY, t);
    } catch {
      // Storage can be switched off; the choice then lasts until the page is reloaded.
    }
  };
  const toggleTheme = () => setTheme(chosen === "dark" ? "light" : "dark");

  return <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) return { theme: DEFAULT_THEME, toggleTheme: () => {}, setTheme: () => {} };
  return ctx;
}

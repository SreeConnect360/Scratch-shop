import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { followBackButton, followTaps, tellApp } from "@/lib/native-app";
import { useInBrowser } from "./use-in-browser";

type Theme = "light" | "dark";
type Ctx = { theme: Theme; toggleTheme: () => void; setTheme: (t: Theme) => void };

const ThemeContext = createContext<Ctx | null>(null);
const STORAGE_KEY = "reevibes-theme";

export function ThemeProvider({ children }: { children: ReactNode }) {
  const isInBrowser = useInBrowser();
  const [chosen, setThemeState] = useState<Theme>(() => {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem(STORAGE_KEY) as Theme | null;
      if (stored === "light" || stored === "dark") {
        return stored;
      }
    }
    return "dark";
  });

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add(chosen);
    root.dataset.theme = chosen;
    try { localStorage.setItem(STORAGE_KEY, chosen); } catch {}
    // The app colours the phone's bars to match, and takes its start screen away.
    tellApp("theme", chosen);
  }, [chosen]);

  useEffect(followTaps, []);
  useEffect(followBackButton, []);

  // The server always draws the dark icon; the page colours are already right before that.
  const theme = isInBrowser ? chosen : "dark";
  const setTheme = (t: Theme) => setThemeState(t);
  const toggleTheme = () => setThemeState((t) => (t === "dark" ? "light" : "dark"));

  return <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) return { theme: "dark" as Theme, toggleTheme: () => {}, setTheme: () => {} };
  return ctx;
}

import { useEffect, useState } from "react";
import { useTheme } from "@/hooks/use-theme";
import type { WebGLSupport } from "./CollectionRail";

const RETRY_MS = 250;

function supportsWebGL(): boolean {
  try {
    const context = document.createElement("canvas").getContext("webgl2");
    context?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!context;
  } catch {
    return false;
  }
}

/** What a rail has to know about the visitor's device: 3D drawing, dark colours and calm motion. */
export function useRailSettings(): { dark: boolean; reducedMotion: boolean; support: WebGLSupport } {
  const { theme } = useTheme();
  const [reducedMotion, setReducedMotion] = useState(false);
  const [support, setSupport] = useState<WebGLSupport>("unknown");

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (supportsWebGL()) {
      setSupport("ready");
      return;
    }
    // A busy graphics card can refuse once, so ask again before drawing the rail without it.
    const retry = setTimeout(() => setSupport(supportsWebGL() ? "ready" : "unavailable"), RETRY_MS);
    return () => clearTimeout(retry);
  }, []);

  return { dark: theme === "dark", reducedMotion, support };
}

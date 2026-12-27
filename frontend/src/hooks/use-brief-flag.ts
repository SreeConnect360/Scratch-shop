import { useCallback, useEffect, useRef, useState } from "react";

const SHOW_MS = 1800;

/** True for a moment after `raise`, for buttons that confirm what they just did. */
export function useBriefFlag(): [boolean, () => void] {
  const [isRaised, setIsRaised] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const raise = useCallback(() => {
    clearTimeout(timer.current);
    setIsRaised(true);
    timer.current = setTimeout(() => setIsRaised(false), SHOW_MS);
  }, []);
  return [isRaised, raise];
}

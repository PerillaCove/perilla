import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import {
  applyDocumentTheme,
  chooseWritingTheme,
  subscribeWritingTheme,
  initialWritingTheme,
  type WritingTheme,
} from "../features/writing/writing-theme-preference";

/** The static page and initial reader both follow the system. The body owns
 * the live reader palette; document chrome shares the app's appearance. */
export const useReaderTheme = () => {
  const [theme, setTheme] = useState<WritingTheme>(initialWritingTheme);

  useEffect(() => subscribeWritingTheme(setTheme), []);

  useLayoutEffect(() => {
    document.body.classList.add("writing-app");
    document.body.dataset.theme = theme;
    applyDocumentTheme(theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    const next: WritingTheme = theme === "dark" ? "light" : "dark";
    chooseWritingTheme(next);
    setTheme(next);
  }, [theme]);

  return { theme, toggleTheme };
};

import type { WritingTheme } from "./writing-theme-preference";
import { CHROME_ICON_BUTTON } from "./chrome-button";

/**
 * The ☀/☾ control for the writing surfaces. Shared by the editor and the
 * public reader so the same affordance sits in the same corner on both.
 */
export const ThemeToggle = ({
  theme,
  onToggle,
  className = "",
}: {
  theme: WritingTheme;
  onToggle: () => void;
  className?: string;
}) => (
  <button
    aria-label={
      theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
    }
    className={`${CHROME_ICON_BUTTON} ${className}`}
    onClick={onToggle}
    type="button"
  >
    {theme === "dark" ? "☾" : "☀"}
  </button>
);

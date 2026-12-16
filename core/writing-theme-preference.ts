import { THEME_CHANGE_EVENT } from "@writing-system/host/preferences";

/** Shared by the editor, reader, and world; independent of React and Jotai. */
export type WritingTheme = "light" | "dark";

// A toggle lasts for this page, until the system next changes appearance.
let override: { theme: WritingTheme; system: WritingTheme } | null = null;

export const preferredWritingTheme = (): WritingTheme =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";

export const initialWritingTheme = (): WritingTheme => {
  const system = preferredWritingTheme();
  // Also reconcile changes that happened while no consumer was mounted.
  if (override && override.system !== system) override = null;
  return override?.theme ?? system;
};

export const chooseWritingTheme = (theme: WritingTheme) => {
  const system = preferredWritingTheme();
  override = theme === system ? null : { theme, system };
  window.dispatchEvent(new CustomEvent(THEME_CHANGE_EVENT));
};

export const subscribeWritingTheme = (
  onChange: (theme: WritingTheme) => void,
): (() => void) => {
  const report = () => onChange(initialWritingTheme());
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const onSystemChange = () => {
    override = null;
    report();
  };
  window.addEventListener(THEME_CHANGE_EVENT, report);
  media.addEventListener("change", onSystemChange);
  report();
  return () => {
    window.removeEventListener(THEME_CHANGE_EVENT, report);
    media.removeEventListener("change", onSystemChange);
  };
};

/** Native widgets and legacy dark: utilities use the same resolved appearance. */
export const applyDocumentTheme = (theme: WritingTheme) => {
  document.documentElement.style.colorScheme = theme;
  document.documentElement.classList.toggle("dark", theme === "dark");
};

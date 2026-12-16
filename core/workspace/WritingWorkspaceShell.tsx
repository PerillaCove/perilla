import { useEffect, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { LABELS } from "@writing-system/host/user-facing-labels";
import { ThemeToggle } from "../ThemeToggle";
import type { WritingTheme } from "@writing-system/host/writing-theme";

export function WritingWorkspaceShell({
  sidebar,
  notice,
  guide,
  children,
  navOpen,
  setNavOpen,
  theme,
  toggleTheme,
  className = "h-full",
}: {
  sidebar: ReactNode;
  notice?: ReactNode;
  guide?: ReactNode;
  children: ReactNode;
  navOpen: boolean;
  setNavOpen(open: boolean): void;
  theme: WritingTheme;
  toggleTheme?(): void;
  className?: string;
}) {
  useEffect(() => {
    if (!navOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setNavOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [navOpen, setNavOpen]);
  return (
    <main
      className={`writing-app relative ${className} w-full overflow-hidden bg-nl-bg font-writing-ui text-sm text-nl-ink`}
      data-theme={theme}
    >
      {/* The host supplies a bounded height so long writings scroll inside
          the editor instead of growing beyond this clipped shell. */}
      <div className="grid h-full grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] lg:grid-cols-[248px_minmax(0,1fr)] lg:grid-rows-1">
        {/* pr-[56px] keeps the title clear of the app menu button, fixed to
            the top-right corner above every route (src/components/AppMenu). */}
        {/* No title in between: the writing announces itself right below,
            and a squeezed truncation adds nothing but noise. */}
        <header className="flex min-w-0 items-center justify-between gap-2 border-b border-nl-line bg-nl-bg py-2 pl-3 pr-[56px] lg:hidden">
          <button
            className="flex h-[34px] shrink-0 items-center gap-1.5 rounded-[9px] border border-nl-line bg-nl-panel px-3 text-[13px] font-medium text-nl-ink-2 transition hover:bg-nl-hover hover:text-nl-ink"
            onClick={() => setNavOpen(true)}
            aria-label={LABELS.openListAria}
            type="button"
          >
            {LABELS.openList}
          </button>
          {toggleTheme ? (
            <ThemeToggle onToggle={toggleTheme} theme={theme} />
          ) : null}
        </header>

        <aside className="hidden min-h-0 border-r border-nl-line bg-nl-bg lg:flex lg:flex-col">
          {sidebar}
        </aside>

        <section className="flex min-h-0 min-w-0 flex-col overflow-hidden">
          {notice}
          {guide}
          {children}
        </section>
      </div>

      <AnimatePresence>
        {navOpen
          ? [
              <motion.div
                key="writings-scrim"
                className="fixed inset-0 z-40 bg-black/30 lg:hidden"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                onClick={() => setNavOpen(false)}
                aria-hidden="true"
              />,
              <motion.div
                key="writings-drawer"
                className="fixed inset-y-0 left-0 z-50 flex w-[85vw] max-w-[320px] flex-col border-r border-nl-line bg-nl-bg shadow-nl-float lg:hidden"
                initial={{ x: "-100%" }}
                animate={{ x: 0 }}
                exit={{ x: "-100%" }}
                transition={{ type: "spring", stiffness: 300, damping: 30 }}
              >
                {sidebar}
              </motion.div>,
            ]
          : null}
      </AnimatePresence>
    </main>
  );
}

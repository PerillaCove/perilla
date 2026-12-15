import type { ReactNode } from "react";

/** The host chooses the contents; chrome and footer keep their own places. */
export function SidebarShell({
  header,
  children,
  footer,
}: {
  header: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="nl-chrome flex h-full min-h-0 flex-col">
      {header}
      {children}
      {footer}
    </div>
  );
}

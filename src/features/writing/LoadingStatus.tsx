import type { ReactNode } from "react";

import "./loading.css";

export function LoadingStatus({
  children,
  size = "page",
  labelHidden = false,
  announce = true,
}: {
  children: ReactNode;
  size?: "page" | "image";
  labelHidden?: boolean;
  announce?: boolean;
}) {
  return (
    <span
      className="pc-loading"
      data-size={size}
      role={announce ? "status" : undefined}
    >
      <span className="pc-loading-mark" aria-hidden="true">
        …
      </span>
      <span className={labelHidden ? "pc-loading-label-hidden" : undefined}>
        {children}
      </span>
    </span>
  );
}

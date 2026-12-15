import type { ButtonHTMLAttributes } from "react";
import "./glass-arrow-button.css";

export function GlassArrowButton({
  direction,
  className = "",
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "aria-label"> & {
  direction: "previous" | "next";
  "aria-label": string;
}) {
  return (
    <button {...props} type="button" className={`nl-glass-arrow ${className}`}>
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={direction === "next" ? "m9 5 7 7-7 7" : "m15 5-7 7 7 7"} />
      </svg>
    </button>
  );
}

import { expect, it } from "vitest";
import { caretPopoverPlacement } from "../popover-placement";
import { connectionsPopoverPlacement } from "../use-connections-popover";

it.each(["caret", "connections"] as const)(
  "%s controls have usable space inside the viewport even at its edges",
  (kind) => {
    for (const viewport of [
      { width: 390, height: 220 },
      { width: 1200, height: 800 },
    ]) {
      for (const caret of [
        null,
        { left: -50, top: -10, bottom: 10 },
        {
          left: viewport.width,
          top: viewport.height - 20,
          bottom: viewport.height,
        },
        {
          left: viewport.width / 2,
          top: viewport.height / 2,
          bottom: viewport.height / 2 + 20,
        },
      ]) {
        const width = 320;
        const placement =
          kind === "caret"
            ? caretPopoverPlacement(caret, 420, viewport, width)
            : connectionsPopoverPlacement(caret, viewport);
        const height = placement.maxHeight!;
        const top =
          placement.top ?? viewport.height - placement.bottom! - height;
        expect(Number.isFinite(placement.left)).toBe(true);
        expect(placement.left).toBeGreaterThanOrEqual(0);
        expect(placement.left).toBeLessThan(viewport.width);
        if (kind === "caret")
          expect(placement.left + width).toBeLessThanOrEqual(viewport.width);
        expect(height).toBeGreaterThan(0);
        expect(top).toBeGreaterThanOrEqual(0);
        expect(top + height).toBeLessThanOrEqual(viewport.height);
      }
    }
  },
);

import { useEffect } from "react";
import { createRoot } from "react-dom/client";
import katex from "katex";
import { registerKatex } from "@writing-system/core/equation-typesetting";
import { ReaderApp } from "./reader/ReaderApp";
import { WorldPage } from "./reader/WorldPage";
import type { Edition, World } from "./Reading";
import "./style";

registerKatex(katex);
const data = document.getElementById("edition");
const mount = document.getElementById("interactive");
if (data && mount) {
  const edition: Edition | World = JSON.parse(data.textContent!);
  function Live() {
    useEffect(() => {
      const fallback = document.getElementById("static")!;
      fallback.remove();
      mount!.hidden = false;
      let hash = location.hash.slice(1);
      try {
        hash = decodeURIComponent(hash);
      } catch {
        /* Keep literal percent signs. */
      }
      if (hash) mount!.querySelector("#" + CSS.escape(hash))?.scrollIntoView();
      return () => {
        mount!.hidden = true;
        mount!.before(fallback);
      };
    }, []);
    return "page" in edition ? (
      <ReaderApp edition={edition} />
    ) : (
      <WorldPage world={edition} />
    );
  }
  createRoot(mount).render(<Live />);
}

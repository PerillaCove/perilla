// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { createSlateEditor } from "platejs";
import { createPlateEditor } from "platejs/react";
import { expect, it, vi } from "vitest";
import { WritingArticle } from "../../WritingArticle";
import { projectPublishedDocument } from "../../article-model";
import { insertConnection } from "../connection-edits";
import { noteEditorPlugins } from "../editor-plugins";
import {
  normalizeWritingDocument,
  serializeWritingDocument,
} from "../writing-document";
import type { WritingValue } from "../writing-types";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
vi.stubGlobal("IntersectionObserver", undefined);
const target = {
  referenceId: "bridge",
  targetNoteId: "private-garden",
  targetBlockId: "soil",
};
const card = {
  type: "connection_card" as const,
  presentation: "excerpt" as const,
  connections: [target],
  children: [{ text: "" }],
};
const cross = {
  referenceId: "bridge",
  slug: "garden",
  noteTitle: "Garden",
  access: "readable" as const,
  blockId: "soil",
  headingText: "Soil",
  anchor: "soil-2",
};

it("inserts a heading excerpt before intact prose, then restores the prose in one undo", () => {
  const prose = {
    type: "p",
    children: [{ text: "Keep writing", italic: true }],
  };
  const editor = createSlateEditor({
    plugins: noteEditorPlugins,
    value: [prose],
  });
  const point = { path: [0, 0], offset: 5 };
  insertConnection(
    editor,
    { anchor: point, focus: point },
    {
      ...target,
      text: "Soil",
      presentation: "excerpt",
    },
  );
  const saved = serializeWritingDocument(editor.children as WritingValue);
  expect(saved.value).toMatchObject([card, prose]);
  expect(editor.selection?.anchor).toEqual({ path: [1, 0], offset: 0 });
  editor.tf.undo();
  expect(editor.children).toMatchObject([prose]);
});

it.each([true, false])(
  "lets arrows reach the gap between a table and an excerpt from either side (table first: %s)",
  (tableFirst) => {
    const table = {
      type: "table",
      children: [
        {
          type: "tr",
          children: [
            {
              type: "td",
              children: [{ type: "p", children: [{ text: "Cell" }] }],
            },
          ],
        },
      ],
    };
    const pair = tableFirst ? [table, card] : [card, table];
    for (const fromTable of [true, false]) {
      const editor = createPlateEditor({
        plugins: noteEditorPlugins,
        value: [...pair, { type: "p", children: [{ text: "" }] }],
      });
      const reverse = tableFirst !== fromTable;
      editor.tf.select(reverse ? editor.api.start([1])! : editor.api.end([0])!);
      editor.tf.moveLine({ reverse });
      editor.tf.insertText("Between");
      expect(editor.children.slice(0, 3)).toMatchObject([
        pair[0],
        { type: "p", children: [{ text: "Between" }] },
        pair[1],
      ]);
    }
  },
);

it("reads the selected section by identity, including its subsections, without importing its anchors or recursing", async () => {
  const { value } = normalizeWritingDocument(
    projectPublishedDocument(
      normalizeWritingDocument([card]).value,
      "self",
      "here",
      [cross],
    ),
  );
  expect(JSON.stringify(value)).not.toContain("private-garden");
  const loadExcerpt = vi.fn(async () => ({
    title: "Garden",
    slug: "garden",
    value: normalizeWritingDocument([
      { type: "h2", blockId: "other", children: [{ text: "Soil" }] },
      { type: "p", children: [{ text: "Previous section" }] },
      { type: "h2", blockId: "soil", children: [{ text: "Soil" }] },
      {
        type: "h3",
        blockId: "humus",
        children: [{ text: "Humus", bold: true }],
      },
      { ...card, connections: [{ ...target, targetNoteId: "old-address" }] },
      { type: "h2", blockId: "end", children: [{ text: "Next section" }] },
    ]).value,
    crossReferences: [{ ...cross, slug: "here" }],
  }));
  const host = document.createElement("div");
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <WritingArticle
          title="Here"
          slug="here"
          writings={[{ slug: "here", title: "Here", aliases: ["old-address"] }]}
          value={value}
          interactive
          crossReferences={[cross]}
          loadExcerpt={loadExcerpt}
        />,
      ),
    );
    expect(host.querySelector("strong")?.textContent).toBe("Humus");
    expect(
      host.querySelector('a[href="/writing/garden/#soil-2"]')?.textContent,
    ).toContain("Garden");
    expect(host.querySelector('a[href="/writing/here/#soil-2"]')).toBeTruthy();
    expect(host.textContent).not.toMatch(/Previous section|Next section/);
    expect(host.querySelector("[data-heading-block-id]")).toBeNull();
    expect(host.querySelectorAll("[data-connection-path]")).toHaveLength(1);
    expect(loadExcerpt).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => root.unmount());
  }
});

it("keeps a live excerpt from borrowing the saved heading of a link to the same section", () => {
  const link = { ...target, referenceId: "link" };
  const references = [
    { ...cross, referenceId: link.referenceId },
    { ...cross, headingText: null, anchor: null },
  ];
  const { value } = projectPublishedDocument(
    normalizeWritingDocument([
      {
        type: "p",
        children: [
          {
            type: "internal_reference",
            connections: [link],
            children: [{ text: "Read more" }],
          },
        ],
      },
      card,
    ]).value,
    "self",
    "here",
    references,
  );
  const article = document.createElement("div");
  article.innerHTML = renderToStaticMarkup(
    <WritingArticle
      title="Here"
      slug="here"
      value={value}
      crossReferences={references}
    />,
  );
  expect(article.querySelector("p a")?.getAttribute("href")).toBe(
    "/writing/garden/#soil-2",
  );
  const quote = article.querySelector("blockquote")!;
  expect(quote.querySelector("a")?.getAttribute("href")).toBe(
    "/writing/garden/",
  );
  expect(quote.textContent).not.toContain("Soil");
});

it("does not fetch or expose the source heading when the published target is locked", async () => {
  const locked = {
    ...cross,
    access: "locked" as const,
    blockId: null,
    headingText: null,
    anchor: null,
  };
  const published = projectPublishedDocument(
    normalizeWritingDocument([card]).value,
    "self",
    "here",
    [locked],
  );
  const loadExcerpt = vi.fn();
  const host = document.createElement("div");
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <WritingArticle
          title="Here"
          slug="here"
          value={published.value}
          interactive
          crossReferences={[locked]}
          loadExcerpt={loadExcerpt}
        />,
      ),
    );
    expect(host.querySelector('a[href="/writing/garden/"]')).toBeTruthy();
    expect(host.innerHTML + JSON.stringify(published)).not.toMatch(
      /soil|private-garden/i,
    );
    expect(loadExcerpt).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
  }
});

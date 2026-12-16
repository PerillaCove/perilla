import { useRef, useState, useEffect } from "react";
import {
  useEditorRef,
  useSelected,
  createPlatePlugin,
  type PlateElementProps,
} from "platejs/react";
import {
  TablePlugin,
  TableCellHeaderPlugin,
  TableCellPlugin,
  TableRowPlugin,
} from "@platejs/table/react";
import {
  deleteColumn,
  deleteRow,
  getColSpan,
  getRowSpan,
  insertTableColumn,
  insertTableRow,
} from "@platejs/table";
import { WritingDiagram } from "../../WritingDiagram";
import { useNodeEdits } from "../use-node-edits";
import { selectBesideBlock } from "../block-edits";

export const diagramExample = "flowchart LR\n  Seed --> Tree";

function DiagramBlock({ attributes, element, children }: PlateElementProps) {
  const editor = useEditorRef();
  const { patch, remove, path } = useNodeEdits(element);
  const source = String(element.source ?? "");
  const [editing, setEditing] = useState(() => source === "");
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (editing) field.current?.focus();
  }, [editing]);
  const done = () => {
    setEditing(false);
    const at = path();
    if (at) selectBesideBlock(editor, at);
    if (!source.trim()) remove();
    editor.tf.focus();
  };
  return (
    <div
      {...attributes}
      contentEditable={false}
      className="writing-diagram-editor"
    >
      {editing ? (
        <>
          <WritingDiagram source={source} />
          <textarea
            aria-label="Mermaid source"
            ref={field}
            rows={Math.max(4, Math.min(12, source.split("\n").length))}
            placeholder={diagramExample}
            value={source}
            onChange={(event) =>
              patch({
                source: event.target.value.replace(
                  /^\s*(`{3,}|~{3,})mermaid[^\S\n]*\r?\n([\s\S]*?)\r?\n\1\s*$/i,
                  "$2",
                ),
              })
            }
            onKeyDown={(event) => {
              event.stopPropagation();
              if (
                event.key === "Escape" ||
                (event.key === "Enter" && (event.metaKey || event.ctrlKey))
              ) {
                event.preventDefault();
                done();
              }
            }}
          />
          <div className="writing-structure-actions">
            <button type="button" onClick={remove}>
              Remove diagram
            </button>
            {!source && (
              <button
                type="button"
                onClick={() => {
                  patch({ source: diagramExample });
                  field.current?.focus();
                }}
              >
                Use example
              </button>
            )}
            <button type="button" onClick={done}>
              Done
            </button>
          </div>
        </>
      ) : (
        <button
          type="button"
          aria-label="Edit diagram"
          className="writing-diagram-open"
          onClick={() => setEditing(true)}
        >
          <WritingDiagram source={source} />
        </button>
      )}
      {children}
    </div>
  );
}

function TableBlock({ attributes, children }: PlateElementProps) {
  const editor = useEditorRef();
  const selected = useSelected();
  return (
    <div {...attributes} className="writing-table">
      <table>
        <tbody>{children}</tbody>
      </table>
      {selected && (
        <div
          contentEditable={false}
          className="writing-structure-actions"
          aria-label="Table controls"
          role="group"
        >
          {(
            [
              ["Add row", insertTableRow],
              ["Add column", insertTableColumn],
              ["Remove row", deleteRow],
              ["Remove column", deleteColumn],
            ] as const
          ).map(([label, action]) => (
            <button
              type="button"
              key={label}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                action(editor);
                editor.tf.focus();
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Cell({ element, attributes, children }: PlateElementProps) {
  const Tag = element.type === "th" ? "th" : "td";
  return (
    <Tag
      {...attributes}
      colSpan={getColSpan(element)}
      rowSpan={getRowSpan(element)}
      style={{
        textAlign: element.align as "center" | "left" | "right" | undefined,
      }}
    >
      {children}
    </Tag>
  );
}

export const structuredBlockPlugins = [
  TablePlugin.withComponent(TableBlock),
  TableRowPlugin.withComponent(({ attributes, children }) => (
    <tr {...attributes}>{children}</tr>
  )),
  TableCellPlugin.extend({
    parsers: {
      html: {
        deserializer: {
          parse: ({ element, type }) => ({
            type:
              element.parentElement?.parentElement?.tagName === "THEAD" ||
              element.getAttribute("role") === "columnheader"
                ? "th"
                : type,
          }),
        },
      },
    },
  }).withComponent(Cell),
  TableCellHeaderPlugin.withComponent(Cell),
  createPlatePlugin({
    key: "diagram",
    node: { isElement: true, isVoid: true, component: DiagramBlock },
  }),
  createPlatePlugin({
    key: "writing_table_navigation",
    handlers: {
      onKeyDown: ({ editor, event }) => {
        if (
          event.key !== "Tab" ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey ||
          event.defaultPrevented ||
          (event.target instanceof HTMLElement &&
            event.target.closest("button,textarea,input"))
        )
          return;
        const cell = editor.api.above({ match: { type: ["td", "th"] } });
        if (!cell) return;
        const direction = event.shiftKey ? "previous" : "next";
        const next = editor.api[direction]({
          at: cell[1],
          match: { type: ["td", "th"] },
        });
        if (next && next[1][0] === cell[1][0])
          editor.tf.select(editor.api.start(next[1]));
        else selectBesideBlock(editor, [cell[1][0]], event.shiftKey);
        event.preventDefault();
      },
    },
  }),
];

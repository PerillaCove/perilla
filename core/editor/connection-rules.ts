import type {
  ConnectionCardElement,
  EditorElement,
  EditorInline,
  ExternalLinkElement,
  InternalReferenceElement,
  ListItemElement,
  ListItemContentElement,
  WritingValue,
  TableElement,
  TableCell,
} from "./writing-types";
import type { AuthoredConnectionReference } from "@writing-system/host/contracts";
import {
  authoredConnectionTargetsOf,
  getInlineText,
  isEditorText,
} from "./writing-document";

/** Retain the original node so edits can locate it after the document shifts. */
export type EditableConnection = {
  text: string;
  path: number[];
} & (
  | {
      node: ExternalLinkElement;
      destination: { kind: "external"; url: string };
      url: string;
    }
  | {
      node: InternalReferenceElement | ConnectionCardElement;
      destination: { kind: "internal" } & AuthoredConnectionReference;
      url?: never;
    }
);

export type ConnectionDestination = EditableConnection["destination"];

type DocumentNode =
  | EditorElement
  | EditorInline
  | ListItemElement
  | ListItemContentElement
  | TableElement["children"][number]
  | TableCell;

export const editableConnectionAtPath = (
  value: WritingValue,
  path: readonly number[] | undefined,
): EditableConnection | null => {
  if (!path || path.length === 0) return null;

  let children: readonly DocumentNode[] = value;
  const walked: number[] = [];
  for (const index of path) {
    const node: DocumentNode | undefined = children[index];
    if (!node || isEditorText(node)) return null;
    walked.push(index);

    if (node.type === "external_link") {
      const url = typeof node.url === "string" ? node.url : "";
      return {
        node,
        path: walked,
        text: getInlineText(node.children),
        destination: { kind: "external", url },
        url,
      };
    }
    if (node.type === "internal_reference" || node.type === "connection_card") {
      const target = authoredConnectionTargetsOf(node)[0];
      if (!target) return null;
      return {
        node,
        path: walked,
        text: getInlineText(node.children),
        destination: { kind: "internal", ...target },
      };
    }
    children = node.children;
  }
  return null;
};

/** The narrower query used by Plate's external-link plugin. */
export const externalLinkAtPath = (
  value: WritingValue,
  path: readonly number[] | undefined,
): EditableConnection | null => {
  const connection = editableConnectionAtPath(value, path);
  return connection?.destination.kind === "external" ? connection : null;
};

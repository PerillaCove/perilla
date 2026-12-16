import type { ReactElement, ReactNode } from "react";
import type { SlateEditor } from "platejs";
import type { WritingEditorServices } from "./editor-services";
import type { PublicationRecord, WritingRecord } from "./writing-api";
import type { AutosaveOutcome } from "@writing-system/core/editor/autosave";
import { LABELS } from "../user-facing-labels";

export type HostOptions = {
  publications: PublicationRecord[];
  chooseEmbed?: (
    onChoose: (insert: (editor: SlateEditor) => void) => void,
    onClose: () => void,
  ) => ReactNode;
};
export function useEditorHost(
  options: HostOptions & {
    note: WritingRecord;
    services: WritingEditorServices;
  },
  _getTitle: () => string,
  _flush: () => Promise<AutosaveOutcome>,
  _markDirty: () => void,
) {
  return {
    foldKey: "writing-system-editor-connections-height",
    widthKey: "writing-system-connections-width",
    toolbar: null,
    publication: null,
    publishOpen: false,
    openPublishPanel: () => {},
    panelActive: false,
    panelLabel: LABELS.connections,
    save: options.services.save,
    chooseEmbed: options.chooseEmbed ?? (() => null),
    overlay: null,
    panel: (
      graph: ReactNode,
      _width: number,
      _collapsed: boolean,
      _open: boolean,
      _collapse: () => void,
    ) => graph,
    wrap: (writing: ReactElement, _column: () => void, _fold: () => void) =>
      writing,
  };
}

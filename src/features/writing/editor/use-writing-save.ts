import type { GraphLayout } from "../contracts";
import { useEffect, useRef, useState } from "react";
import { AutosaveScheduler, type AutosaveOutcome } from "./autosave";
import { useStableHandler } from "./use-stable-handler";
import type { SaveWriting, SaveWritingResult } from "./editor-services";
import type { WritingRecord } from "./writing-api";
import type { WritingValue } from "./writing-types";
import { extractPlainText, serializeWritingDocument } from "./writing-document";
import { LABELS } from "../user-facing-labels";

export type SaveState =
  "clean" | "dirty" | "saving" | "saved" | "error" | "conflict";

/** One lifecycle per mounted writing; editor values and history stay in Plate. */
export function useWritingSave({
  note,
  snapshot,
  save,
  onSaved,
  onDirtyChange,
}: {
  note: WritingRecord;
  snapshot(): {
    title: string;
    value: WritingValue;
    saveFields?: import("./editor-services").SaveFields;
    graphLayout?: GraphLayout;
  };
  save: SaveWriting;
  onSaved(note: WritingRecord): void;
  onDirtyChange(dirty: boolean): void;
}) {
  const [saveState, setSaveState] = useState<SaveState>("clean");
  const [message, setMessage] = useState("");
  const version = useRef(note.version);
  const dirty = useRef(false);
  const generation = useRef(0);
  const conflict = useRef(false);
  const alive = useRef(false);
  const scheduler = useRef<AutosaveScheduler | null>(null);
  const performSave = useStableHandler(async (): Promise<AutosaveOutcome> => {
    if (!alive.current) return "clean";
    if (conflict.current) return "conflict";
    if (!dirty.current) return "clean";
    const savingGeneration = generation.current;
    const current = snapshot();
    const document = serializeWritingDocument(current.value);
    setSaveState("saving");
    setMessage("Autosaving...");
    let result: SaveWritingResult;
    try {
      result = await save(note.id, {
        ...current.saveFields,
        expectedVersion: version.current,
        title: current.title.trim() || LABELS.untitled,
        document,
        graphLayout: current.graphLayout,
        documentSchemaVersion: document.schemaVersion,
        extractedText: extractPlainText(document.value),
      });
    } catch (error) {
      result = {
        kind: "error",
        message: error instanceof Error ? error.message : "Unable to autosave.",
      };
    }
    if (!alive.current) return "clean";
    if (result.kind === "saved") {
      version.current = result.writing.version;
      onSaved(result.writing);
      if (generation.current === savingGeneration) {
        dirty.current = false;
        onDirtyChange(false);
        setSaveState("saved");
        setMessage(
          result.writing.graphLayoutPending
            ? LABELS.graphLayoutPending
            : "Saved.",
        );
      } else {
        setSaveState("dirty");
        setMessage("");
      }
      return "saved";
    }
    dirty.current = true;
    onDirtyChange(true);
    if (result.kind === "conflict") {
      conflict.current = true;
      scheduler.current?.pause();
      setSaveState("conflict");
      setMessage(LABELS.saveConflict);
      return "conflict";
    }
    setSaveState("error");
    setMessage(result.message);
    return "error";
  });
  if (!scheduler.current)
    scheduler.current = new AutosaveScheduler({
      delayMs: 1200,
      save: performSave,
    });
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      scheduler.current?.dispose();
    };
  }, []);
  const markDirty = useStableHandler(() => {
    dirty.current = true;
    generation.current += 1;
    onDirtyChange(true);
    if (conflict.current) {
      setSaveState("conflict");
      setMessage(LABELS.saveConflict);
      return;
    }
    setMessage("");
    setSaveState((state) => (state === "saving" ? state : "dirty"));
    scheduler.current!.markDirty();
  });
  const flushPendingSave = useStableHandler(() => scheduler.current!.flush());
  const setAutosaveDeferred = useStableHandler((deferred: boolean) =>
    scheduler.current!.setDeferred(deferred),
  );
  const hasPendingChanges = useStableHandler(
    () => dirty.current || scheduler.current!.hasPendingChanges(),
  );
  return {
    saveState,
    setSaveState,
    message,
    setMessage,
    markDirty,
    flushPendingSave,
    setAutosaveDeferred,
    hasPendingChanges,
  };
}

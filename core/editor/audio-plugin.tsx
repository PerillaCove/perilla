import { useContext } from "react";
import { createPlatePlugin, type PlateElementProps } from "platejs/react";
import { AudioPlayer } from "../AudioPlayer";
import { TITLE_AUDIO } from "../audio-presentation";
import { LABELS } from "@writing-system/host/user-facing-labels";
import type { AudioElement } from "./writing-types";
import { MediaUiContext } from "./media-ui";
import { useNodeEdits } from "./use-node-edits";
import { NodeTextField } from "./components/NodeTextField";
import { fileMediaType, isAudioType } from "./media-rules";
import { EditorOpening } from "./editor-opening";
import { useAudioAnchor } from "../AudioAttachment";
import { HeadingSectionContext } from "./use-collapsed-sections";

function AudioFigure(props: PlateElementProps) {
  const node = props.element as AudioElement;
  const anchor = useAudioAnchor(props.element);
  const { collapsedIds, toggleSection } = useContext(HeadingSectionContext);
  const { remove, patch } = useNodeEdits(props.element);
  const { resolveAudio, replaceAudio } = useContext(MediaUiContext);
  const figure = (
    <figure
      {...props.attributes}
      className="writing-audio"
      data-attached-audio={anchor ? "" : undefined}
    >
      <div contentEditable={false} data-media-playback="">
        <AudioPlayer
          node={node}
          editorHeading={
            <NodeTextField
              inline
              className="media-audio-name"
              label={LABELS.audio.title}
              placeholder="Listen"
              value={node.title ?? ""}
              onCommit={(title) => patch({ title })}
            />
          }
          editorActions={
            <div
              className="media-audio-actions"
              role="group"
              aria-label={LABELS.mediaActions}
            >
              {replaceAudio ? (
                <button
                  type="button"
                  onClick={() => replaceAudio(props.element)}
                >
                  {LABELS.audio.replace}
                </button>
              ) : null}
              <button type="button" onClick={remove}>
                Remove
              </button>
            </div>
          }
          anchor={anchor}
          onAnchorActivate={() => {
            if (typeof anchor === "string" && collapsedIds.has(anchor))
              toggleSection(anchor);
          }}
          interactive
          resolveSource={resolveAudio}
        />
      </div>
      {props.children}
    </figure>
  );
  return anchor === TITLE_AUDIO ? (
    <EditorOpening>{figure}</EditorOpening>
  ) : (
    figure
  );
}

export const AudioPlugin = createPlatePlugin({
  key: "audio",
  options: {
    onDropFiles: null as ((files: File[]) => void) | null,
  },
  handlers: {
    onDragOver: ({ event, getOption }) => {
      if (!getOption("onDropFiles")) return;
      if (
        Array.from(event.dataTransfer.items).some(
          (item) =>
            item.kind === "file" && (!item.type || isAudioType(item.type)),
        )
      ) {
        event.preventDefault();
        return true;
      }
    },
    onDrop: ({ editor, event, getOption }) => {
      const upload = getOption("onDropFiles");
      if (!upload) return;
      const files = Array.from(event.dataTransfer.files).filter((file) =>
        isAudioType(fileMediaType(file)),
      );
      if (!files.length) return;
      event.preventDefault();
      event.stopPropagation();
      const range = editor.api.findEventRange(event);
      if (range) editor.tf.select(range);
      upload(files);
      return true;
    },
  },
  node: {
    isElement: true,
    isVoid: true,
    type: "audio",
    component: AudioFigure,
  },
});

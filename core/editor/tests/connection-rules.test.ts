import { describe, expect, it } from "vitest";
import {
  editableConnectionAtPath,
  externalLinkAtPath,
} from "../connection-rules";
import { normalizeWritingDocument } from "../writing-document";
import type { ConnectionCardElement } from "../writing-types";

const value = normalizeWritingDocument({
  schemaVersion: 1,
  value: [
    {
      type: "p",
      children: [
        { text: "See " },
        {
          type: "internal_reference",
          connections: [
            {
              referenceId: "ref-garden",
              targetNoteId: "note-garden",
              targetBlockId: null,
            },
          ],
          children: [{ text: "the garden" }],
        },
        { text: " or " },
        {
          type: "external_link",
          url: "https://example.com/",
          children: [{ text: "the web" }],
        },
      ],
    },
  ],
}).value;

describe("editableConnectionAtPath", () => {
  it("returns the original card node when editing its target", () => {
    const target = {
      referenceId: "ref-card",
      targetNoteId: "garden",
      targetBlockId: null,
    };
    const card: ConnectionCardElement = {
      type: "connection_card",
      connections: [target],
      children: [{ text: "" }],
    };
    const connection = editableConnectionAtPath([card], [0]);
    expect(connection?.node).toBe(card);
    expect(connection?.destination).toEqual({ kind: "internal", ...target });
  });

  it("finds an authored connection in ordinary prose", () => {
    expect(editableConnectionAtPath(value, [0, 1, 0])).toMatchObject({
      destination: {
        kind: "internal",
        referenceId: "ref-garden",
        targetNoteId: "note-garden",
        targetBlockId: null,
      },
      path: [0, 1],
      text: "the garden",
    });
  });

  it("finds a web address through the same query", () => {
    expect(editableConnectionAtPath(value, [0, 3, 0])).toMatchObject({
      destination: { kind: "external", url: "https://example.com/" },
      path: [0, 3],
      text: "the web",
    });
    expect(externalLinkAtPath(value, [0, 3, 0])).not.toBeNull();
  });

  it("answers null for unconnected words and missing selections", () => {
    expect(editableConnectionAtPath(value, [0, 0])).toBeNull();
    expect(editableConnectionAtPath(value, undefined)).toBeNull();
  });
});

import { expect, it } from "vitest";
import { checkDocument } from "./draft-document";

it("refuses to silently erase unsupported embeds on opening a draft", () => {
  const value = [{ type: "embed", component: "unregistered", props: {} }];
  expect(() => checkDocument({ schemaVersion: 1, value })).toThrow(
    /unsupported embed/i,
  );
});

it("stops before an older editor can overwrite a newer document", () => {
  const value = [{ type: "p", children: [{ text: "Keep this" }] }];
  expect(() => checkDocument({ schemaVersion: 2, value })).toThrow(/version/i);
  expect(() =>
    checkDocument([...value, { type: "unknown", children: [] }]),
  ).toThrow(/block/i);
});

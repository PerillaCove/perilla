import { extractPlainText } from "./editor/writing-document";
import type { WritingValue } from "./editor/writing-types";

export const writingWordCount = (value: WritingValue) =>
  extractPlainText(value).trim().split(/\s+/).filter(Boolean).length;

import type { WritingLinkTarget } from "./contracts";

// Local drafts connect by ID. Ordinary web links always stay external.
export const writingPageFromUrl = (_url: string): WritingLinkTarget | null =>
  null;
export const canonicalWritingPageUrl = (_url: string): string | null => null;
export const isSiteUrl = (_url: string) => false;
export const writingUrl = (_slug: string) => null;
export const headingShareUrl = (_url: string | null, _anchor: string) => null;

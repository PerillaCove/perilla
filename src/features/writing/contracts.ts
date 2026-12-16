import type { PublishedWritingDirectoryEntry } from "../../contracts";
export * from "../../contracts";

export type DirectoryEntry = PublishedWritingDirectoryEntry & {
  description: string;
  publishedAt: string;
  isPaid?: boolean;
};

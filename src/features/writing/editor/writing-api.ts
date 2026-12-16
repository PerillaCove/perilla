export type {
  WritingRecord,
  PublicationRecord,
  AssetRecord,
} from "../contracts";

export const isUnsupportedMedia = (error: unknown) =>
  error instanceof Error && "status" in error && error.status === 415;

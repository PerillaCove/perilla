import type {
  GraphLayout,
  PublishedImage,
} from "@writing-system/host/contracts";
import type {
  AssetRecord,
  WritingRecord,
} from "@writing-system/host/editor/writing-api";

export type WritingUpdate = {
  graphLayout?: GraphLayout;
  expectedVersion: number;
  title: string;
  document: unknown;
  documentSchemaVersion: number;
  extractedText: string;
};
export type SaveWritingResult =
  | { kind: "saved"; writing: WritingRecord }
  | { kind: "conflict" }
  | { kind: "error"; message: string };
export type SaveWriting = (
  id: string,
  update: WritingUpdate,
) => Promise<SaveWritingResult>;
export type AssetResolver = ((id: string) => Promise<{
  url: string;
  image?: PublishedImage;
  expiresAt?: string | null;
}>) & {
  invalidate?(id: string): void;
};

export type WritingMediaServices = {
  upload(file: File, writingId?: string): Promise<AssetRecord>;
  preflight?(value: unknown, files?: File[]): Promise<void>;
  ownership?: {
    limits(): Promise<{ maxUploadBytes: number; maxMediaBytes: number }>;
    list(writingId: string): Promise<AssetRecord[]>;
    copy(
      writingId: string,
      assetIds: string[],
      requestId: string,
    ): Promise<{ assets: { sourceAssetId: string; asset: AssetRecord }[] }>;
    read(asset: AssetRecord): Promise<File>;
  };
  attach(writingId: string, assetId: string): Promise<unknown>;
  remove(assetId: string): Promise<unknown>;
};

/** A host supplies effects explicitly. Omitted features never acquire an API fallback. */
export type WritingEditorServices = {
  save: SaveWriting;
  resolveAsset?: AssetResolver;
  media?: WritingMediaServices;
};

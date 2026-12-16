import type { AssetRecord } from "@writing-system/host/editor/writing-api";
import type {
  WritingEditorServices,
  WritingMediaServices,
  WritingUpdate,
} from "./editor-services";
import { LABELS } from "@writing-system/host/user-facing-labels";

import { collectAssetIds, remapAssetIds } from "../asset-references";

/** One editor session. History stays in Plate; only replacement file identities and bounded Undo bytes live here. */
export function createMediaSession(
  writingId: string,
  document: unknown,
  services: WritingEditorServices,
) {
  const media = services.media!;
  const ownership = media.ownership!;
  const records = new Map<string, AssetRecord>();
  const files = new Map<string, File>();
  const replacements = new Map<string, string>();
  let saved = new Set(collectAssetIds(document));
  const staged = new Set<string>();
  let loaded: Promise<void> | undefined;
  let limitsPromise: ReturnType<typeof ownership.limits> | undefined;
  const limits = () =>
    (limitsPromise ??= ownership.limits().catch((error) => {
      limitsPromise = undefined;
      throw error;
    }));
  const load = () =>
    (loaded ??= ownership
      .list(writingId)
      .then((items) => {
        for (const item of items) records.set(item.id, item);
      })
      .catch((error) => {
        loaded = undefined;
        throw error;
      }));
  const resolveId = (id: string): string => {
    while (replacements.has(id)) id = replacements.get(id)!;
    return id;
  };
  const retain = async (id: string, file: File) => {
    const { maxMediaBytes } = await limits();
    if (file.size > maxMediaBytes) return;
    files.delete(id);
    files.set(id, file);
    // Keep up to one current allocation plus one removed allocation, never an unbounded history of files.
    let bytes = [...files.values()].reduce((sum, item) => sum + item.size, 0);
    while (bytes > maxMediaBytes * 2 || files.size > 128) {
      const oldest = files.keys().next().value!;
      bytes -= files.get(oldest)!.size;
      files.delete(oldest);
    }
  };
  const remember = async (rawId: string) => {
    const id = resolveId(rawId);
    if (files.has(id)) return files.get(id)!;
    await load();
    const record = records.get(id);
    if (!record || record.byteSize > (await limits()).maxMediaBytes) return;
    const file = await ownership.read(record);
    await retain(id, file);
    return file;
  };
  const checkLimits = async (ids: string[], incoming: File[] = []) => {
    await load();
    const { maxUploadBytes, maxMediaBytes } = await limits();
    if (incoming.some((file) => file.size > maxUploadBytes))
      throw new Error(LABELS.imageTooLarge(maxUploadBytes));
    const bytes = (ids: string[]) =>
      ids.reduce(
        (sum, id) => sum + (records.get(resolveId(id))?.byteSize ?? 0),
        0,
      );
    const total =
      bytes(ids) + incoming.reduce((sum, file) => sum + file.size, 0);
    if (total > Math.max(maxMediaBytes, bytes([...saved])))
      throw new Error(LABELS.mediaLimitReached(maxMediaBytes));
  };
  const preflight = (value: unknown, incoming: File[] = []) =>
    checkLimits(collectAssetIds(value), incoming);
  const upload = async (file: File) => {
    const { maxUploadBytes } = await limits();
    if (file.size > maxUploadBytes)
      throw new Error(LABELS.imageTooLarge(maxUploadBytes));
    const asset = await media.upload(file, writingId);
    records.set(asset.id, asset);
    staged.add(asset.id);
    await retain(asset.id, file);
    return asset;
  };
  const remove = async (id: string) => {
    await media.remove(id);
    staged.delete(id);
    records.delete(id);
    files.delete(id);
  };
  const prepare = async <T>(
    value: T,
    current: unknown,
    restoring: boolean,
  ): Promise<T> => {
    const mapped = remapAssetIds(value, resolveId);
    if (!collectAssetIds(mapped).length) return mapped;
    await load();
    const ids = collectAssetIds(mapped).filter(
      (id) => !saved.has(id) && (restoring || !staged.has(id)),
    );
    const changes = new Map<string, string>();
    const created: string[] = [];
    try {
      for (const id of ids) {
        let asset: AssetRecord;
        try {
          const copied = await ownership.copy(
            writingId,
            [id],
            crypto.randomUUID(),
          );
          asset = copied.assets[0].asset;
        } catch (error) {
          const gone = error as { status?: number; code?: string };
          const file = restoring && files.get(id);
          if (
            !file ||
            (gone.status !== 404 && gone.code !== "IMAGE_UNAVAILABLE")
          )
            throw error;
          asset = await upload(file);
        }
        records.set(asset.id, asset);
        changes.set(id, asset.id);
        if (asset.id !== id) created.push(asset.id);
      }
      const result = remapAssetIds(mapped, (id) => changes.get(id) ?? id);
      await checkLimits([
        ...new Set([...collectAssetIds(current), ...collectAssetIds(result)]),
      ]);
      for (const id of changes.values()) staged.add(id);
      if (restoring)
        for (const [before, after] of changes)
          if (before !== after) replacements.set(before, after);
      return result;
    } catch (error) {
      await Promise.allSettled(created.map(remove));
      throw error;
    }
  };
  return {
    preflight,
    remember,
    remap: <T>(value: T) => remapAssetIds(value, resolveId),
    importFragment: <T>(fragment: T, current: unknown) =>
      prepare(fragment, current, false),
    media: {
      ...media,
      upload,
      remove,
      preflight,
    } satisfies WritingMediaServices,
    resolveAsset: services.resolveAsset
      ? Object.assign((id: string) => services.resolveAsset!(resolveId(id)), {
          invalidate: (id: string) =>
            services.resolveAsset?.invalidate?.(resolveId(id)),
        })
      : undefined,
    resolveAudio: services.resolveAsset
      ? (id: string) => services.resolveAsset!(resolveId(id))
      : undefined,
    async save(id: string, input: WritingUpdate) {
      const nextIds = new Set(
        collectAssetIds(remapAssetIds(input.document, resolveId)),
      );
      // Preserve removed originals before the save makes provider cleanup eligible.
      await Promise.allSettled(
        [...saved].filter((id) => !nextIds.has(id)).map(remember),
      );
      const nextDocument = await prepare(input.document, null, true);
      const result = await services.save(id, {
        ...input,
        document: nextDocument,
      });
      if (result.kind === "saved") {
        saved = new Set(collectAssetIds(nextDocument));
        for (const id of saved) staged.delete(id);
      }
      return result;
    },
  };
}

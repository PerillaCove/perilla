/**
 * One presigned download URL per media card. A resolution that lands after
 * the card moved on — a swapped asset, an unmount — is dropped rather than
 * shown. The editor host supplies resolution; there is no network fallback.
 */

import { useContext, useEffect, useState } from "react";
import { MediaUiContext } from "./media-ui";
import type { AssetResolver } from "./editor-services";

export const useAssetUrl = (
  assetId: string,
  resolveAsset?: AssetResolver,
  enabled = true,
) => {
  const media = useContext(MediaUiContext);
  const load = resolveAsset ?? media.resolveAsset;
  const [download, setDownload] = useState<Awaited<ReturnType<AssetResolver>>>({
    url: "",
  });
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    // A swapped asset starts clean: the old picture must not keep showing
    // under the new node's text, and a failure for the new asset must be
    // visible rather than masked by a stale success.
    setDownload({ url: "" });
    setError("");
    if (!enabled || !assetId || !load) return;
    void load(assetId)
      .then((download) => {
        if (!cancelled) setDownload(download);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [assetId, load, enabled]);

  return { ...download, error, invalidate: () => load?.invalidate?.(assetId) };
};

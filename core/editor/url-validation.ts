import { canonicalWritingPageUrl } from "@writing-system/host/writing-page-url";

const SAFE_SCHEMES = new Set(["http:", "https:"]);

export const normalizeExternalUrl = (rawUrl: string) => {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  try {
    const url = new URL(trimmed);
    if (!SAFE_SCHEMES.has(url.protocol)) return null;
    return canonicalWritingPageUrl(url.toString()) ?? url.toString();
  } catch {
    return null;
  }
};

export const isSafeExternalUrl = (rawUrl: string) =>
  normalizeExternalUrl(rawUrl) !== null;

import {
  customEmbeds,
  type EmbedProps,
} from "@writing-system/host/embed-registry";

export type EmbedDefinition = {
  /** Registry key stored as `component` on the node. */
  key: string;
  readProps?: (
    input: Record<string, unknown>,
    fields: EmbedProps,
  ) => EmbedProps | null;
  /** Human label for the editor. */
  label: string;
  /** Props that must be present and non-empty strings. */
  requiredStringProps: string[];
  /** Optional props kept when present, with their expected primitive type. */
  optionalProps: Record<string, "string" | "number">;
  /**
   * Prop names holding an asset id. These make the embed participate in
   * asset collection so the bytes are pushed to storage on publish.
   */
  assetProps: string[];
};

const definitions: EmbedDefinition[] = [
  ...customEmbeds,
  {
    key: "youtube",
    label: "YouTube video",
    requiredStringProps: ["videoId"],
    optionalProps: { title: "string", width: "number", height: "number" },
    assetProps: [],
  },
  {
    key: "video",
    label: "Self-hosted video",
    requiredStringProps: ["assetId"],
    optionalProps: {
      title: "string",
      posterAssetId: "string",
      width: "number",
      height: "number",
    },
    assetProps: ["assetId", "posterAssetId"],
  },
];

export const EMBED_REGISTRY: ReadonlyMap<string, EmbedDefinition> = new Map(
  definitions.map((definition) => [definition.key, definition]),
);

export const getEmbedDefinition = (component: unknown) =>
  typeof component === "string"
    ? (EMBED_REGISTRY.get(component) ?? null)
    : null;

/** YouTube ids are opaque; keep the character set tight rather than trusting input. */
const YOUTUBE_ID = /^[A-Za-z0-9_-]{6,32}$/;

/**
 * Returns the props to persist, or null when the node cannot be rendered
 * safely. Unknown props are dropped rather than carried along.
 */
export const normalizeEmbedProps = (
  definition: EmbedDefinition,
  raw: unknown,
): EmbedProps | null => {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw))
    return null;
  const input = raw as Record<string, unknown>;
  const props: EmbedProps = {};

  for (const name of definition.requiredStringProps) {
    const value = input[name];
    if (typeof value !== "string" || !value.trim()) return null;
    props[name] = value.trim();
  }

  for (const [name, kind] of Object.entries(definition.optionalProps)) {
    const value = input[name];
    if (kind === "string" && typeof value === "string" && value.trim()) {
      props[name] = value.trim();
    }
    if (
      kind === "number" &&
      typeof value === "number" &&
      Number.isFinite(value)
    ) {
      props[name] = value;
    }
  }

  if (definition.key === "youtube" && !YOUTUBE_ID.test(String(props.videoId))) {
    return null;
  }

  return definition.readProps ? definition.readProps(input, props) : props;
};

const intrinsicSize = (props: EmbedProps) => ({
  width: typeof props.width === "number" ? props.width : 0,
  height: typeof props.height === "number" ? props.height : 0,
});

/**
 * Intrinsic aspect ratio for reserving layout space, so embeds do not shift
 * the page as they load. Falls back to 16:9.
 */
export const embedAspectRatio = (props: EmbedProps): string => {
  const { width, height } = intrinsicSize(props);
  return width > 0 && height > 0 ? `${width} / ${height}` : "16 / 9";
};

/**
 * Portrait media would be absurdly tall at full column width, so cap it by
 * viewport height and let the aspect ratio derive the width. Landscape media
 * simply fills the column.
 */
export const embedMaxWidth = (props: EmbedProps): string => {
  const { width, height } = intrinsicSize(props);
  if (width > 0 && height > width) {
    return `min(100%, calc(70vh * ${width} / ${height}))`;
  }
  return "100%";
};

import { getEmbedDefinition, normalizeEmbedProps } from "./embed-registry";

type RecordValue = Record<string, unknown>;
const record = (value: unknown): value is RecordValue =>
  !!value && typeof value === "object" && !Array.isArray(value);

/** Only document containers and declared media slots carry asset identity.
 * Collection shares this walk without allocating a replacement document;
 * remapping copies only changed containers, preserving Slate's untouched nodes. */
function walkAssets<T>(
  value: T,
  visit: (id: string) => string,
  remap: boolean,
): T {
  const field = (
    object: RecordValue,
    key: string,
    id = object[key],
  ): RecordValue => {
    if (typeof id !== "string" || !id) return object;
    const next = visit(id);
    return remap && next !== id ? { ...object, [key]: next } : object;
  };
  const array = (items: unknown[], transform: (item: unknown) => unknown) => {
    let result: unknown[] | undefined;
    for (let index = 0; index < items.length; index++) {
      const next = transform(items[index]);
      if (next !== items[index]) {
        result ??= items.slice();
        result[index] = next;
      }
    }
    return result ?? items;
  };
  const walkNode = (input: unknown): unknown => {
    if (!record(input)) return input;
    if (
      input.type === "image" ||
      input.type === "cover" ||
      input.type === "audio"
    )
      return field(input, "assetId");
    if (input.type === "image_gallery" && Array.isArray(input.items)) {
      const items = array(input.items, (item) =>
        record(item) ? field(item, "assetId") : item,
      );
      return items === input.items ? input : { ...input, items };
    }
    if (input.type === "embed" && record(input.props)) {
      const definition = getEmbedDefinition(input.component);
      const normalized =
        definition && normalizeEmbedProps(definition, input.props);
      if (!normalized) return input;
      let props = input.props;
      for (const key of definition.assetProps)
        if (typeof normalized[key] === "string" && normalized[key])
          props = field(props, key, normalized[key]);
      return props === input.props ? input : { ...input, props };
    }
    return input;
  };
  // Envelopes are read only at the entry boundary. An unknown node's payload
  // is not a nested document, even when it contains value/content arrays.
  if (record(value)) {
    const key = Array.isArray(value.value)
      ? "value"
      : value.type !== "plain-text" && Array.isArray(value.content)
        ? "content"
        : null;
    if (key) {
      const next = array(value[key] as unknown[], walkNode);
      return (next === value[key] ? value : { ...value, [key]: next }) as T;
    }
  }
  return (Array.isArray(value) ? array(value, walkNode) : walkNode(value)) as T;
}

export function collectAssetIds(value: unknown): string[] {
  const ids = new Set<string>();
  walkAssets(
    value,
    (id) => {
      ids.add(id);
      return id;
    },
    false,
  );
  return [...ids];
}

export function remapAssetIds<T>(value: T, replace: (id: string) => string): T {
  return walkAssets(value, replace, true);
}

import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

export type SearchPickerItem<T> = {
  id: string;
  searchText: string;
  value: T;
  label: ReactNode;
  selected?: boolean;
};
export type SearchPickerGroup<T> = {
  id: string;
  label?: ReactNode;
  searchText?: string;
  items: SearchPickerItem<T>[];
};

/** Search, focus, and selection are shared; callers own what can be chosen. */
export function SearchPicker<T>({
  groups,
  label,
  empty,
  queryPrompt,
  tone = "action",
  onSelect,
  onCancel,
  clearOnSelect = false,
  autoFocus = true,
}: {
  groups: SearchPickerGroup<T>[];
  label: string;
  empty: string;
  queryPrompt?: string;
  tone?: "action" | "connection";
  onSelect(value: T): void;
  onCancel?(): void;
  clearOnSelect?: boolean;
  autoFocus?: boolean;
}) {
  const focusColor =
    tone === "connection"
      ? "focus:border-nl-connection focus:ring-nl-connection"
      : "focus:border-nl-accent focus:ring-nl-accent";
  const selectedColor =
    tone === "connection"
      ? "bg-nl-connection-soft text-nl-connection-ink"
      : "bg-nl-accent-soft text-nl-accent-ink";
  const focusRingColor =
    tone === "connection"
      ? "focus-visible:ring-nl-connection"
      : "focus-visible:ring-nl-accent";
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const needle = query.trim().toLowerCase();
  const filtered = groups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          !needle ||
          group.searchText?.toLowerCase().includes(needle) ||
          item.searchText.toLowerCase().includes(needle),
      ),
    }))
    .filter((group) => group.items.length);
  const flat = filtered.flatMap((group) => group.items);
  const active =
    activeIndex === null || !flat.length
      ? null
      : Math.min(activeIndex, flat.length - 1);
  const activeId = active === null ? undefined : `${id}-${active}`;
  useLayoutEffect(() => {
    if (autoFocus) input.current?.focus({ preventScroll: true });
  }, [autoFocus]);
  useLayoutEffect(() => {
    if (activeId)
      list.current
        ?.querySelector<HTMLElement>(`[id="${activeId}"]`)
        ?.scrollIntoView?.({ block: "nearest" });
  }, [activeId, query]);
  const choose = (item: SearchPickerItem<T>) => {
    onSelect(item.value);
    if (clearOnSelect) {
      setQuery("");
      setActiveIndex(null);
      input.current?.focus({ preventScroll: true });
    }
  };
  let index = -1;
  return (
    <>
      <input
        ref={input}
        type="search"
        role="combobox"
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={queryPrompt ? Boolean(needle) : true}
        aria-controls={`${id}-results`}
        aria-activedescendant={activeId}
        className={`mb-1.5 w-full shrink-0 rounded-[7px] border border-nl-line bg-nl-bg px-2.5 py-1.5 text-[13px] text-nl-ink outline-none placeholder:text-nl-ink-3 focus:ring-2 ${focusColor}`}
        placeholder={label}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActiveIndex(event.target.value.trim() ? 0 : null);
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (!["Escape", "ArrowDown", "ArrowUp", "Enter"].includes(event.key))
            return;
          event.stopPropagation();
          event.preventDefault();
          if (event.key === "Escape") onCancel?.();
          if (event.key === "ArrowDown")
            setActiveIndex(
              active === null ? 0 : Math.min(active + 1, flat.length - 1),
            );
          if (event.key === "ArrowUp")
            setActiveIndex(
              active === null ? flat.length - 1 : Math.max(active - 1, 0),
            );
          if (event.key === "Enter" && active !== null) choose(flat[active]);
        }}
      />
      <div
        ref={list}
        id={`${id}-results`}
        role="listbox"
        aria-label={label}
        className="min-h-0 max-h-56 flex-1 overflow-auto"
      >
        {queryPrompt && !needle ? (
          <p role="status" className="px-2 py-3 text-[13px] text-nl-ink-3">
            {queryPrompt}
          </p>
        ) : !flat.length ? (
          <p role="status" className="px-2 py-3 text-[13px] text-nl-ink-3">
            {empty}
          </p>
        ) : (
          filtered.map((group) => (
            <div
              key={group.id}
              role="group"
              aria-label={
                typeof group.label === "string" ? group.label : undefined
              }
            >
              {group.label ? (
                <p className="truncate px-2 pb-0.5 pt-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-nl-ink-3">
                  {group.label}
                </p>
              ) : null}
              {group.items.map((item) => {
                index += 1;
                return (
                  <button
                    key={item.id}
                    id={`${id}-${index}`}
                    role="option"
                    aria-selected={Boolean(item.selected)}
                    aria-pressed={Boolean(item.selected)}
                    type="button"
                    className={`block w-full rounded-[7px] px-2 py-2 text-left text-[13px] focus-visible:outline-none focus-visible:ring-2 ${focusRingColor} ${item.selected ? selectedColor : index === active ? "bg-nl-hover text-nl-ink" : "text-nl-ink hover:bg-nl-hover"}`}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => choose(item)}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          ))
        )}
      </div>
    </>
  );
}

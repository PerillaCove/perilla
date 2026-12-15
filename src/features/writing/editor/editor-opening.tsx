import { createContext, useContext, type ReactNode } from "react";

export const EditorOpeningContext = createContext<{
  title: ReactNode;
  status: string;
} | null>(null);

// An opening recording stays in Plate's document and hosts the title chrome.
export function EditorOpening({ children }: { children?: ReactNode }) {
  const opening = useContext(EditorOpeningContext);
  if (!opening) return children;
  return (
    <header className="writing-opening writing-editor-opening">
      <div contentEditable={false}>{opening.title}</div>
      {children}
      <div
        contentEditable={false}
        className="writing-editor-status font-writing-ui text-[12.5px] text-nl-ink-3"
      >
        {opening.status}
      </div>
    </header>
  );
}

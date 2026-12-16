import { useMemo, useState } from "react";
import { WorldSearch } from "@writing-system/core/WorldSearch";
import { ThemeToggle } from "@writing-system/core/ThemeToggle";
import { IslandCardContent } from "@writing-system/core/IslandCardContent";
import { Highlighted } from "@writing-system/core/sidebar-chrome";
import { highlightMatches, displayTerms } from "../contracts/search";
import type { World } from "../Reading";
import { readerSearchResults } from "@writing-system/core/reader/reader-search-results";
import { useReaderTheme } from "@writing-system/core/reader/reader-theme";

export function WorldPage({ world }: { world: World }) {
  const { theme, toggleTheme } = useReaderTheme();
  const [query, setQuery] = useState("");
  const corpus = useMemo(() => new Map(world.corpus), [world]);
  const matches = readerSearchResults(world.directory, corpus, query, []);
  const entries = new Map(world.directory.map((entry) => [entry.slug, entry]));
  return (
    <div className="world-scroll">
      <main className="island-world">
        <header className="world-profile">
          <div className="world-heading">
            <h1>
              <strong>Writings</strong>
            </h1>
          </div>
          <div className="world-toolbar">
            <div className="world-controls">
              <ThemeToggle theme={theme} onToggle={toggleTheme} />
            </div>
          </div>
          <WorldSearch alwaysExpanded value={query} onChange={setQuery}>
            {query && (
              <p>
                {matches.items.length} of {world.directory.length}
              </p>
            )}
          </WorldSearch>
        </header>
        <div className="world-islands" data-site-home="">
          {matches.items.map((match, i) => {
            const writing = entries.get(match.slug)!;
            return (
              <article
                className="world-island"
                key={writing.slug}
                data-island-slug={writing.slug}
              >
                <a href={"/writing/" + writing.slug + "/"}>
                  <IslandCardContent
                    title={writing.title}
                    image={{
                      src: writing.previewImageUrl,
                      loading: i === 0 ? "eager" : "lazy",
                    }}
                  />
                  {query && (
                    <span className="world-snippet">
                      <Highlighted
                        segments={highlightMatches(
                          match.snippet,
                          displayTerms(query),
                        )}
                      />
                    </span>
                  )}
                </a>
                {!query && writing.description.trim() && (
                  <p className="world-description">{writing.description}</p>
                )}
              </article>
            );
          })}
        </div>
      </main>
    </div>
  );
}

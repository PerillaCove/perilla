# Perilla 📝

Perilla is an open structure for writing and flowing ideas across any and all domains.

A pure thought can become an island unto itself, far away from others, but still seamlessly linkable through the Perilla architecture. A single sentence, for instance, can be the bridge between a gastronomy island and a money one. Used by [PerillaCove](https://perillacove.com).

## Local writing and shared rendering

```mermaid
flowchart TD
  A["Perilla"] --> E["Shared editor"]
  E <-->|In Perilla| L["Drafts and attachments in this browser"]
  L --> S["Local search and connections"]
  H["Separate publishing host"] --> E
  H --> R["Shared article renderer"]
  H --> P["Host-owned publishing, access and delivery"]
```

## One connection, two perspectives

```mermaid
flowchart TD
  R["Reference"] -->|Follows the island| C
  H["Hyperlink"] -->|Follows the URL| C
  C["Passage in A<br/>↓<br/>Heading in B"]
  C -->|Authored in A| A["Outgoing from A"]
  C -->|Derived for B| B["Incoming to B"]
  style C fill:#edf3ef,stroke:#597364,color:#203c2d
```

## Architecture of a separate publishing host

### From draft to publication

```mermaid
flowchart TD
  D["Private draft"] -->|Publish or republish| P["Published words<br/>and outgoing connections"]
  D -->|Keep editing| D
  P -->|Free| F["Full island<br/>HTML and data"]
  P -->|Gated| G["Public preview<br/>HTML and data"]
  G -->|Server verifies access| B["Full text and<br/>protected media"]
  G -->|Untick Gated| U["No purchase obligation<br/>No accepted pledge in force"]
  U -->|Both required| S["Free<br/>Same publication<br/>Same URL"]
  style P fill:#edf1f7,stroke:#687c9a,color:#293b53
```

### HTML first, then the interactive reader

```mermaid
flowchart TD
  H["Static HTML<br/>Ready to read"]
  H --> R["Reader, styles<br/>and island data"]
  R --> M["Same article<br/>rendered in a hidden view"]
  M -->|Swap when ready| I["Interactive reader"]
  M -->|Startup failure| F["Original HTML"]
  H -.->|In parallel| D["Island directory"]
  H -.->|In parallel| C["Incoming connections<br/>and saved layout"]
  D -.->|When available| I
  C -.->|When available| I
  style H fill:#edf1f7,stroke:#687c9a,color:#293b53
  style I fill:#edf3ef,stroke:#597364,color:#203c2d
```

### How republishing A changes the graph

```mermaid
flowchart TD
  Old["Before<br/>D → A → B"] -->|Republish A| New["After<br/>D → A → C"]
  New --> Page["A’s new HTML<br/>and reader data"]
  New --> Others["Updates on<br/>other islands"]
  Others -->|Former destination| B["Incoming to B<br/>Remove A → B"]
  Others -->|New destination| C["Incoming to C<br/>Add A → C"]
  Others -->|Incoming to A| D["D → A<br/>Refresh D’s public layout"]
  New --> A["A’s connections<br/>and the directory"]
  Page & B & C & D & A --> Cache["Purge affected caches"]
  style Old fill:#f4f0e7,stroke:#9a825b,color:#403724
  style New fill:#edf3ef,stroke:#597364,color:#203c2d
```

### Where connections appear

```mermaid
flowchart TD
  O["Outgoing connections"] -->|To other islands| G["Island graph"]
  L["Author’s saved layout"] -->|Without republishing| G
  G -->|Rearrange| T["Temporary layout<br/>for this reader"]
  O --> M["Title and<br/>heading markers"]
  I["Incoming connections"] --> M
  M -->|Preview| P["Only what the reader<br/>can access"]
  M -->|Follow| D["Destination"]
  D -->|Back| S["Original passage"]
  style G fill:#edf3ef,stroke:#597364,color:#203c2d
  style M fill:#edf3ef,stroke:#597364,color:#203c2d
```

### Harnessing the hash map

```mermaid
flowchart TD
  E["Editor"] -->|Writing and heading IDs| W["Target writing<br/>and heading"]
  P["Publisher"] -->|Destination| C["Incoming connections"]
  R["Reader"] -->|Current or former slug| I["Published island"]
  W -->|Reuse| D["Across references<br/>in one draft"]
  C -->|Reuse| A["Across islands<br/>in one update"]
  I -->|Reuse| L["Until a new<br/>directory loads"]
  classDef lookup fill:#edf3ef,stroke:#597364,color:#203c2d
  class W,C,I lookup
```

### Media ownership

```mermaid
flowchart LR
  W["Island"] -->|Owns| M["Private originals"]
  M -->|When shared| P["Public copies"]
  W -.->|May use| I["Site images"]
  S["Site"] -->|Owns| I
```

### When a slug becomes available

```mermaid
flowchart TD
  P["Published<br/>Free or gated"] -->|Withdraw| Q{"Purchase<br/>obligation?"}
  Q -->|Paid or unresolved checkout| R["Retired<br/>Slug reserved"]
  R -->|Even after draft deletion| B["Buyers retain access"]
  Q -->|None| U["Unpublished"]
  R -->|Last obligation clears| U
  U -->|After cleanup| S["Slug available<br/>to any author"]
  U --> W["Identity, history and<br/>prior redirects intact"]
  style P fill:#edf1f7,stroke:#687c9a,color:#293b53
  style R fill:#f4f0e7,stroke:#9a825b,color:#403724
  style U fill:#edf3ef,stroke:#597364,color:#203c2d
```

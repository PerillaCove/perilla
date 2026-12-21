# Perilla 📝

Perilla is an open structure for writing and flowing ideas across any and all domains.

A pure thought can become an island unto itself, far away from others, but still seamlessly linkable through the Perilla architecture. A single sentence, for instance, can be the bridge between a gastronomy island and a money one. Used by [PerillaCove](https://perillacove.com).

## The architecture

### Connectedness

```mermaid
flowchart TD
  R["Connection"] --> C["A<br/>↓<br/>B"]
  C -->|Authored in A| A["Outgoing from A"]
  C -->|Derived for B| B["Incoming to B"]
  style C fill:#edf3ef,stroke:#597364,color:#203c2d
```

### Composition

```mermaid
flowchart TD
  subgraph Core["Core"]
    E["Editor"]
    R["Article renderer"]
  end
  A["Perilla"] --> L["Local drafts, media<br/>and search"]
  A --> E
  C["PerillaCove"] --> E
  C --> R
  C --> P["Published world"]
```

## How [perillacove.com](https://perillacove.com) uses Perilla

### Published islands, gated or free

```mermaid
flowchart TD
  D["Private draft"] -->|Publish or republish| P["Published words<br/>and outgoing connections"]
  D -->|Keep editing| D
  P -->|Free| F["Full Island"]
  P -->|Gated| G["Public preview"]
  G -->|With access| B["Full Gated Island"]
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
  H -.->|In parallel| D["Island Map"]
  H -.->|In parallel| C["Incoming connections<br/>and graph positions"]
  D -.->|When available| I
  C -.->|When available| I
  style H fill:#edf1f7,stroke:#687c9a,color:#293b53
  style I fill:#edf3ef,stroke:#597364,color:#203c2d
```

### How republishing A changes the graph

```mermaid
flowchart TD
  Old["Before<br/>D → A → B"] -->|Republish A| New["After<br/>D → A → C"]
  New --> Page["A links to C<br/>in HTML and<br/>in the reader"]
  New --> Others["Updates on<br/>other islands"]
  Others -->|Former destination| B["Incoming to B<br/>Remove A → B"]
  Others -->|New destination| C["Incoming to C<br/>Add A → C"]
  Others -->|Without republishing D| D["D’s link shows<br/>whether A is<br/>free or gated.<br/>A stays in place<br/>in D’s graph."]
  New --> A["Update A in the<br/>island map"]
  Page & B & C & D & A --> Cache["Purge affected caches"]
  style Old fill:#f4f0e7,stroke:#9a825b,color:#403724
  style New fill:#edf3ef,stroke:#597364,color:#203c2d
```

### Where connections appear

```mermaid
flowchart TD
  O["Outgoing connections"] -->|To other islands| G["Island graph"]
  E["Author moves nodes<br/>in the editor"] --> L["Saved positions"]
  L -->|Without republishing| G
  G -->|Reader rearranges| T["Temporary positions<br/>for this reader"]
  O --> M["Title and<br/>heading markers"]
  I["Incoming connections"] --> M
  M -->|Preview| P["Only what the reader<br/>can access"]
  M -->|Follow| D["Destination"]
  D -->|Back| S["Original passage"]
  style G fill:#edf3ef,stroke:#597364,color:#203c2d
  style M fill:#edf3ef,stroke:#597364,color:#203c2d
```

### Search

```mermaid
flowchart TD
  Q["Query"] --> E["Editor"]
  Q --> R["Reader"]
  E --> D["My islands<br/>including private drafts"]
  D --> A["All results"]
  R --> P["Public content"]
  R -->|With access| G["Gated content"]
  P & G --> M["Combined results"]
  classDef results fill:#edf3ef,stroke:#597364,color:#203c2d
  class A,M results
```

### Media ownership

```mermaid
flowchart LR
  W["Island"] -->|Owns| M["Private originals"]
  M -->|When shared| P["Public copies"]
  W -.->|May use| I["Site images"]
  S["Site"] -->|Owns| I
```

### When a URL slug becomes available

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

## Harnessing the hash map

Inspired by [Elegant Software](https://perillacove.com/writing/elegant-software/?section=the-hash-map#the-hash-map).

```mermaid
flowchart TD
  E["Editor"] -->|Island and heading IDs| W["Target island<br/>and heading"]
  P["Publisher"] -->|Destination| C["Incoming connections"]
  R["Reader"] -->|Current or former slug| I["Published island"]
  W -->|Reuse| D["Across references<br/>in one draft"]
  C -->|Reuse| A["Across islands<br/>in one update"]
  I -->|Reuse| L["Until the island map<br/>is rebuilt"]
  classDef lookup fill:#edf3ef,stroke:#597364,color:#203c2d
  class W,C,I lookup
```

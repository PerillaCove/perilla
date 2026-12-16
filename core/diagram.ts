import mermaid from "mermaid";
import { detectFlowchart, flowchart } from "@mermaid-js/diagram-flowchart";
import theme from "@writing-system/host/diagram-theme.css?inline";
import flowTheme from "@writing-system/host/flowchart-theme.css?inline";

const accentTones = ["coral", "sky", "blend"] as const;
const decisionShapes = new Set(["diamond", "question", "decision", "diam"]);
const rectangularShapes = new Set([
  "square",
  "squareRect",
  "rect",
  "proc",
  "process",
  "rectangle",
  "note",
  "round",
  "rounded",
  "event",
  "roundedRect",
  "state",
]);
const fillOf = (styles: string[]) =>
  styles.filter((style) => /^fill\s*:/i.test(style)).at(-1);
const flowPaint = `<defs>
  <linearGradient id="pc-spectrum"><stop class="coral-stop"/><stop offset="1" class="sky-stop"/></linearGradient>
</defs>`;

const ready = mermaid.registerExternalDiagrams(
  [
    {
      ...flowchart,
      id: "flowchart-v2",
      detector: (text: string) => detectFlowchart(text) === "flowchart-v2",
      layout(model, context) {
        // Lay out the actual card outlines so branches meet the new boundaries.
        const fills = new Map(
          model.classes.map((c) => [c.id, fillOf(c.styles)]),
        );
        const groups = new Map<string, string>();
        const incoming = new Map<string, string>();
        const edges = model.edges.map((edge) => {
          const answer = edge.text.trim().toLowerCase();
          const tone =
            answer === "yes" ? "sky" : answer === "no" ? "coral" : "neutral";
          // A shared destination only takes a branch color when its paths agree.
          const previous = incoming.get(edge.end);
          incoming.set(
            edge.end,
            previous && previous !== tone ? "neutral" : tone,
          );
          if (tone === "neutral") return edge;
          return {
            ...edge,
            style: [
              ...(edge.style ?? []),
              `stroke:var(--mermaid-${tone}-line)`,
              `color:var(--mermaid-${tone}-ink)`,
            ],
          };
        });
        const vertices = model.vertices.map((v) => {
          const shape = v.type ?? "rect";
          const question = decisionShapes.has(shape);
          const card = question || rectangularShapes.has(shape);
          const fill =
            fillOf(v.styles) ??
            v.classes
              .map((c) => fills.get(c))
              .filter(Boolean)
              .at(-1);
          let tone = incoming.get(v.id) ?? "entry";
          if (question) tone = "decision";
          else if (tone === "neutral" && fill) {
            if (!groups.has(fill))
              groups.set(fill, accentTones[groups.size % accentTones.length]);
            tone = groups.get(fill)!;
          }
          return {
            ...v,
            type: card ? "rounded" : v.type,
            classes: [...v.classes, ...(card ? ["pc-card"] : []), "pc-" + tone],
          };
        });
        return flowchart.layout({ ...model, vertices, edges }, context);
      },
    } satisfies typeof flowchart,
  ],
  { replace: true },
);

mermaid.initialize({
  startOnLoad: false,
  securityLevel: "strict",
  theme: "neutral",
  fontFamily: "Georgia, serif",
  flowchart: {
    minNodeWidth: 98,
    wrappingWidth: 180,
    rankSpacing: 48,
    nodeSpacing: 26,
    padding: 14,
  },
});

export type DiagramImage =
  | { type: string; src: string; alt: string; width: number; height: number }
  | { error: string };

export async function renderDiagram(source: string): Promise<DiagramImage> {
  try {
    await ready;
    const { svg, diagramType, width, height } = await mermaid.render(
      "figure",
      source,
      mermaid.detectType(source) === "flowchart-v2"
        ? {
            config: {
              fontFamily: "system-ui, sans-serif",
              curve: "rounded",
              themeVariables: {
                fontSize: "15px",
                arrowheadGap: 4,
                arrowheadLength: 5,
                arrowheadWidth: 6,
              },
            },
          }
        : undefined,
    );
    // An image document isolates diagram markup from the article and picks up
    // the embedding element's color scheme, including an explicit theme choice.
    const flowStyles =
      diagramType === "flowchart-v2"
        ? flowPaint + "<style>" + flowTheme + "</style>"
        : "";
    const themed = svg.replace(
      /<svg\b[^>]*>/,
      (opening) => opening + "<style>" + theme + "</style>" + flowStyles,
    );
    const description =
      source.match(/^\s*accDescr\s*:\s*(.+)$/im)?.[1] ??
      source.match(/^\s*accDescr\s*\{([^}]+)\}/im)?.[1]?.trim() ??
      source.match(/^\s*(?:accTitle\s*:|title\s+)\s*(.+)$/im)?.[1];
    return {
      type: diagramType,
      src: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(themed),
      alt: description || diagramType + ": " + source,
      width,
      height,
    };
  } catch (error) {
    return {
      error:
        error instanceof Error ? error.message : "Unable to draw this diagram.",
    };
  }
}

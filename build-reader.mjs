import { build } from "vite";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { zipSync, strToU8 } from "fflate";

// All published diagrams have already been rendered to isolated image data.
const result = await build({
  publicDir: false,
  plugins: [
    {
      name: "published-diagrams",
      enforce: "pre",
      resolveId(id) {
        if (id === "./diagram") return "\0published-diagrams";
      },
      load(id) {
        if (id === "\0published-diagrams")
          return 'export function renderDiagram(){return {error:"Diagram unavailable"}}';
      },
    },
  ],
  build: {
    write: false,
    cssCodeSplit: false,
    rollupOptions: {
      input: "src/reader.tsx",
      output: {
        entryFileNames: "reader.js",
        assetFileNames: (asset) =>
          asset.names.some((name) => name.endsWith(".css"))
            ? "reader.css"
            : "assets/[name]-[hash][extname]",
      },
    },
  },
});
const archive = { "LICENSE.txt": await readFile("LICENSE") };
for (const item of result.output) {
  const data = item.type === "chunk" ? item.code : item.source;
  archive[item.fileName] = typeof data === "string" ? strToU8(data) : data;
}
if (
  !archive["reader.css"] ||
  !archive["reader.js"] ||
  !archive["THIRD-PARTY-LICENSES.md"]
)
  throw new Error("Missing reader assets");
await mkdir("public", { recursive: true });
await writeFile("public/reader.zip", zipSync(archive));

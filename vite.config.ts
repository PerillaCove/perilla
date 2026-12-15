import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";

export default defineConfig({
  plugins: [react()],
  build: { license: { fileName: "THIRD-PARTY-LICENSES.md" } },
  test: { server: { deps: { inline: ["@platejs/math"] } } },
});

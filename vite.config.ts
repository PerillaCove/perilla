import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";

export default defineConfig({
  appType: "mpa",
  // Older installs may still have a generated site archive in public/.
  publicDir: false,
  plugins: [react()],
  build: { license: { fileName: "THIRD-PARTY-LICENSES.md" } },
  test: { server: { deps: { inline: ["@platejs/math"] } } },
});

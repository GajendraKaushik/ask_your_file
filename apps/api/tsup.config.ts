import { defineConfig } from "tsup";

/** The shared package is bundled because the API runs from dist/ without the workspace's source. */
export default defineConfig({
  entry: ["src/server.ts"],
  format: ["esm"],
  target: "node22",
  clean: true,
  splitting: false,
  noExternal: ["@cwyd/shared"],
});

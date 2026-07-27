import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

export default defineConfig({
  plugins: [react()],
  build: {
    lib: {
      entry: {
        index: resolve(__dirname, "src/index.ts"),
        chakra: resolve(__dirname, "src/chakra.ts"),
        vanilla: resolve(__dirname, "src/vanilla.ts"),
      },
      formats: ["es", "cjs"],
      fileName: (format, entryName) => `${entryName}.${format === "es" ? "js" : "cjs"}`,
    },
    rollupOptions: {
      external: ["@chakra-ui/react", "@emotion/react", "react", "react-dom", "react/jsx-runtime"],
    },
  },
});

import { defineConfig } from "vite";
import { resolve } from "node:path";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const extensionDir = resolve(__dirname, "extension");
const distDir = resolve(extensionDir, "dist");

function manifestPlugin() {
  return {
    name: "emit-manifest",
    closeBundle() {
      mkdirSync(distDir, { recursive: true });
      const raw = readFileSync(resolve(extensionDir, "manifest.template.json"), "utf8");
      writeFileSync(resolve(distDir, "manifest.json"), raw);
    },
  };
}

export default defineConfig({
  root: extensionDir,
  base: "./",
  publicDir: false,
  plugins: [manifestPlugin()],
  build: {
    outDir: distDir,
    emptyDir: true,
    /** Readable JS + maps: easier to debug in DevTools than a single minified line. */
    minify: false,
    sourcemap: true,
    target: "es2022",
    rollupOptions: {
      input: {
        "service-worker": resolve(extensionDir, "src/background/service-worker.ts"),
        "content-script": resolve(extensionDir, "src/content/content-script.ts"),
        sidepanel: resolve(extensionDir, "sidepanel.html"),
        options: resolve(extensionDir, "options.html"),
      },
      output: {
        entryFileNames: "[name].js",
        chunkFileNames: "chunks/[name]-[hash].js",
        assetFileNames: (info) =>
          info.names?.[0]?.endsWith(".html") ? "[name][extname]" : "assets/[name]-[hash][extname]",
      },
    },
  },
});

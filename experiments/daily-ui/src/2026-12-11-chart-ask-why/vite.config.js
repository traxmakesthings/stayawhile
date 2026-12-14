import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { dialkit } from "dialkit/vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// One self-contained index.html, so the build can be published as a claude.ai artifact.
export default defineConfig({
  plugins: [react(), dialkit(), viteSingleFile()],
});

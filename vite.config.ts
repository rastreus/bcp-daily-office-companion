import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Relative base so the built site works from the GitHub Pages project
// path (rastreus.github.io/bcp-daily-office-companion/) or any subpath.
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
});

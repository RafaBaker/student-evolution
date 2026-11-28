import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  root: import.meta.dirname,
  plugins: [react()],
  server: {
    port: Number(process.env.PORT) || 3000,
    strictPort: true,
  },
  build: {
    outDir: "../dist/game",
    emptyOutDir: true,
  },
});

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: "./",
  server: { host: "0.0.0.0", port: 3005, strictPort: true },
  preview: { host: "0.0.0.0", port: 3005, strictPort: true },
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 2000,
  },
});

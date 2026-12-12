import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const backend = process.env.VITE_API_URL || "http://127.0.0.1:8000";
export default defineConfig({
  base: "/platform/", plugins: [react()],
  server: {
    port: 5173,
    proxy: Object.fromEntries(["/api", "/integration", "/operations", "/demo", "/research-centre", "/research-assets", "/exports", "/platform/theme"].map(prefix => [prefix, backend])),
  },
});

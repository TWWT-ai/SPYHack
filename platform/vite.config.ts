import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const backend = process.env.VITE_API_URL;
export default defineConfig({
  base: "./", plugins: [react()],
  server: { port: 5173, proxy: backend ? { "/api": backend } : undefined },
});

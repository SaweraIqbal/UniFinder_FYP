import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const inDocker = !!process.env.IN_DOCKER;

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    watch: inDocker ? { usePolling: true } : undefined,
    hmr: inDocker ? { clientPort: 8080 } : undefined,
    proxy: {
      "/api": "http://localhost:5000",
    },
  },
  build: {
    // Warn when any single chunk exceeds 400 KB
    chunkSizeWarningLimit: 400,
    rollupOptions: {
      output: {
        // Vite 8 uses rolldown which requires manualChunks as a function
        manualChunks(id) {
          if (id.includes("node_modules/react/") || id.includes("node_modules/react-dom/")) {
            return "vendor-react";
          }
          if (id.includes("node_modules/react-router")) {
            return "vendor-router";
          }
          if (id.includes("node_modules/recharts") || id.includes("node_modules/d3-") || id.includes("node_modules/victory-")) {
            return "vendor-recharts";
          }
          if (id.includes("node_modules/react-toastify")) {
            return "vendor-toast";
          }
          if (id.includes("node_modules/lucide-react")) {
            return "vendor-icons";
          }
        },
      },
    },
  },
});

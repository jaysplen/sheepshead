import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, root, "");
  const apiTarget = env.VITE_API_ORIGIN ?? "http://localhost:3001";

  return {
    root,
    plugins: [react()],
    resolve: {
      alias: {
        "@": path.join(root, "src")
      }
    },
    server: {
      port: 5173,
      proxy: {
        "/socket.io": {
          target: apiTarget,
          ws: true
        }
      }
    },
    build: {
      outDir: "dist",
      emptyOutDir: true
    }
  };
});

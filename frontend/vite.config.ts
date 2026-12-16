import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
const apiProxy = process.env.GORENT_API_PROXY ?? "http://127.0.0.1:4000";

export default defineConfig({
  plugins: [tailwindcss(), react()],
  server: {
    port: 5173,
    host: "127.0.0.1",
    proxy: {
      "/api": apiProxy,
      "/socket.io": { target: apiProxy, ws: true }
    }
  }
});

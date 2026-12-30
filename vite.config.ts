import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  // The admin console's demo switch (VITE_ADMIN_DEMO=1, from the shell or an .env file) is a build-time
  // constant, so normal builds fold it to "" and drop the demo code.
  const demo = loadEnv(mode, ".", "VITE_").VITE_ADMIN_DEMO === "1";
  return {
    plugins: [react()],
    define: { "import.meta.env.VITE_ADMIN_DEMO": JSON.stringify(demo ? "1" : "") },
    server: { port: 5173 },
    preview: { port: 4173 },
    // Two pages: the app, and the online Tape Deck with its guest booth (/deck/ and /live/<show>).
    build: { rollupOptions: { input: { main: "index.html", deck: "deck/index.html" } } },
  };
});

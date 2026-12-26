import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig(({ command }) => ({
  // Discover the route's icons before the first browser request on a cold start.
  optimizeDeps: { include: ["lucide-react"] },
  resolve: { tsconfigPaths: true },
  plugins: [tailwindcss(), reactRouter()],
  build: { license: { fileName: "third-party-notices.json" } },
  // Bundle these packages so a cold instance opens about 200 files, not 1,200.
  // The development server keeps loading them from node_modules.
  ssr: {
    noExternal:
      command === "build"
        ? ["lucide-react", "drizzle-orm", "better-auth", /^@better-auth\//]
        : [],
  },
  // Match the exact development origin used by cookies and Google OAuth.
  server: {
    port:
      command === "serve" && process.env.BETTER_AUTH_URL
        ? Number(new URL(process.env.BETTER_AUTH_URL).port)
        : 5173,
    strictPort: true,
  },
}));

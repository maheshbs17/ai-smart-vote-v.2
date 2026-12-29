import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

const SUPABASE_ENV_KEYS = ["VITE_SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY"] as const;

/**
 * Vite inlines VITE_* values into the bundle at build time. A build without them
 * ships an app that throws "Supabase is not configured" on the first auth call,
 * so fail the build instead. Set VITE_ALLOW_UNCONFIGURED_SUPABASE=true to opt out
 * when an auth-less build is intentional.
 */
function requireSupabaseEnv(): Plugin {
  return {
    name: "require-supabase-env",
    apply: "build",
    configResolved(config) {
      if (String(config.env.VITE_ALLOW_UNCONFIGURED_SUPABASE ?? "").trim() === "true") return;
      const missing = SUPABASE_ENV_KEYS.filter((key) => !String(config.env[key] ?? "").trim());
      if (missing.length === 0) return;
      throw new Error(
        `Missing build-time environment variable(s): ${missing.join(", ")}.\n` +
          "Vite inlines VITE_* values at build time, so they must exist in the build " +
          "environment itself (Vercel: Project Settings -> Environment Variables, set for " +
          "Production and Preview), and the project must be redeployed afterwards. " +
          "Local builds read frontend/.env.local.",
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), requireSupabaseEnv()],
  server: {
    host: "0.0.0.0",
    proxy: {
      "/api": {
        target: process.env.API_PROXY_TARGET || "http://127.0.0.1:8000",
        changeOrigin: true,
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          "vendor-react": ["react", "react-dom", "react-router-dom"],
          "vendor-three": ["three", "@react-three/fiber", "@react-three/drei"],
          "vendor-charts": ["recharts"],
          "vendor-motion": ["framer-motion", "gsap", "lenis"],
          "vendor-supabase": ["@supabase/supabase-js"],
        },
      },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    execArgv: [`--localstorage-file=${resolve(process.cwd(), ".vitest-localstorage")}`],
    restoreMocks: true,
    exclude: ["**/node_modules/**", "**/dist/**", "tests/e2e/**"],
  },
});

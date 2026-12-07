import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { nitro } from "nitro/vite";

// Bridge Vercel's native Supabase integration variables into Vite's public VITE_* env at build time
if (!process.env["VITE_SUPABASE_URL"]) {
  const url = process.env["NEXT_PUBLIC_SUPABASE_URL"] || process.env["SUPABASE_URL"];
  if (url) process.env["VITE_SUPABASE_URL"] = url;
}
if (!process.env["VITE_SUPABASE_PUBLISHABLE_KEY"]) {
  const key =
    process.env["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"] ||
    process.env["SUPABASE_PUBLISHABLE_KEY"] ||
    process.env["NEXT_PUBLIC_SUPABASE_ANON_KEY"] ||
    process.env["SUPABASE_ANON_KEY"];
  if (key) process.env["VITE_SUPABASE_PUBLISHABLE_KEY"] = key;
}
if (!process.env["VITE_APP_BASE_URL"] && process.env["VERCEL_PROJECT_PRODUCTION_URL"]) {
  process.env["VITE_APP_BASE_URL"] = `https://${process.env["VERCEL_PROJECT_PRODUCTION_URL"]}`;
}

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  plugins: [
    tanstackStart({
      server: {
        entry: "server",
      },
    }),
    viteReact(),
    tailwindcss(),
    nitro(),
  ],
});

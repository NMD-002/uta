import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Lets phones on your Wi-Fi use the dev server (npm run dev only). Without this, Next.js blocks the
  // page's scripts for any address other than localhost, so buttons and search do nothing.
  allowedDevOrigins: ["*.local", "192.168.*.*", "10.*.*.*", "172.*.*.*"],
  // Files the server reads at runtime, so hosts like Vercel ship them with the server code
  outputFileTracingIncludes: {
    "/**": ["./node_modules/kuromoji/dict/**/*", "./data/dict.json", "./data/lyrics/**/*"],
  },
  serverExternalPackages: [
    "kuroshiro",
    "kuroshiro-analyzer-kuromoji",
    "kuromoji",
  ],
};

export default nextConfig;

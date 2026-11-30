import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Local sign-in redirects go to 127.0.0.1 (Supabase's site_url), so let the dev server serve that origin too.
  allowedDevOrigins: ["127.0.0.1"],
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
};

export default nextConfig;

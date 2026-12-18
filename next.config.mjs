import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const tailwindLoaderPath = require.resolve("@tailwindcss/turbopack");

/** @type {import('next').NextConfig} */
const nextConfig = {
  /* config options here */
  serverExternalPackages: ["sql.js"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  webpack(config, { dev, isServer }) {
    if (!isServer && Array.isArray(config.module?.rules)) {
      for (const rule of config.module.rules) {
        if (!Array.isArray(rule?.oneOf)) {
          continue;
        }
        for (const subRule of rule.oneOf) {
          if (
            Array.isArray(subRule?.use) &&
            subRule.use.some(
              (u) =>
                typeof u === "object" &&
                typeof u?.loader === "string" &&
                u.loader.includes("postcss-loader")
            )
          ) {
            subRule.use.push({
              loader: tailwindLoaderPath,
              options: {
                optimize: !dev,
              },
            });
          }
        }
      }
    }
    return config;
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(self)",
          },
        ],
      },
    ];
  },
};

export default nextConfig;

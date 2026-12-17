// `output: "standalone"` is what App Runtime runs (app.yml: node .next/standalone/server.js).
// `turbopack.root` and `outputFileTracingRoot` are pinned to this directory: Next.js 16 walks up
// looking for a lockfile and silently re-roots the project if it finds one in a parent directory.
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// `npm run build:try` sets NEXT_PUBLIC_SAMPLE_MODE=1 to export the browser-only sample for
// GitHub Pages under /sfguide-support-desk/try. That build uses app/**/*.sample.tsx as its pages,
// so the API routes (route.ts) are left out; lib/sample answers /api/* in the browser.
const sample = process.env.NEXT_PUBLIC_SAMPLE_MODE === "1";

/** @type {import('next').NextConfig} */
const nextConfig = sample
  ? {
      output: "export",
      basePath: "/sfguide-support-desk/try",
      trailingSlash: true,
      // Two entries: with a single one, the webpack app loader receives a string (Next.js 16.4).
      pageExtensions: ["sample.tsx", "sample.ts"],
      turbopack: { root: __dirname },
      images: { unoptimized: true },
      devIndicators: false,
    }
  : {
      output: "standalone",
      outputFileTracingRoot: __dirname,
      turbopack: { root: __dirname },
      images: { unoptimized: true },
      // snowflake-sdk uses dynamic requires and optional native addons. Keep it and the
      // SAR SDK external so the standalone server loads them from node_modules.
      serverExternalPackages: ["@snowflake/sar-sdk", "snowflake-sdk"],
    };

export default nextConfig;

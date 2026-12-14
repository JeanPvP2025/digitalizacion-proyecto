import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  output: process.env.NODRIA_PORTABLE_BUILD === "true" ? "standalone" : undefined,
  distDir: process.env.NODRIA_PORTABLE_BUILD === "true"
    ? process.env.NODRIA_PORTABLE_BUILD_DIR ?? ".next-portable"
    : ".next",
  typescript: process.env.NODRIA_PORTABLE_BUILD === "true"
    ? { tsconfigPath: process.env.NODRIA_PORTABLE_TSCONFIG_PATH ?? ".tsconfig.portable.json" }
    : undefined,
  images: {
    // Local technical SVGs are served as static vector assets with unoptimized={true}.
    // dangerouslyAllowSVG is disabled to prevent SVG ingestion vulnerabilities.
    dangerouslyAllowSVG: false,
    contentDispositionType: "attachment",
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
    remotePatterns: [
      { protocol: "https", hostname: "thumb.pccomponentes.com", pathname: "/articles/**" },
      { protocol: "https", hostname: "thumb.pccomponentes.com", pathname: "/w-*/articles/**" },
      { protocol: "https", hostname: "img.pccomponentes.com", pathname: "/articles/**" },
    ],
  },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'" },
      ],
    }];
  },
};

export default nextConfig;

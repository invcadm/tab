import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
  // Wallet popups need to keep a handle on the opener.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
];

// Only the per-request endpoints. /api/token and /api/qr are public data and
// set their own (cacheable) headers.
const privateApi = ["/api/pay", "/api/quote", "/api/status", "/api/tokens"];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async headers() {
    return [
      ...privateApi.map((source) => ({
        source,
        headers: [
          { key: "Cache-Control", value: "no-store, max-age=0" },
          ...securityHeaders,
        ],
      })),
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;

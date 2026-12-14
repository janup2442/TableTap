import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

/**
 * Content Security Policy.
 * - Razorpay Checkout loads a script and opens an iframe from razorpay.com.
 * - Supabase is contacted by the browser only for optional Realtime (wss).
 *   Data, auth and images go through this app's domain (FR-18).
 * - 'unsafe-inline' for scripts is needed for Next.js inline bootstrap scripts
 *   without per-request nonces. 'unsafe-eval' is allowed in dev only.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://checkout.razorpay.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.razorpay.com",
  "font-src 'self' data:",
  `connect-src 'self' https://*.razorpay.com${supabaseUrl ? ` ${supabaseUrl} ${supabaseUrl.replace("https://", "wss://")}` : ""}`,
  "frame-src https://api.razorpay.com https://checkout.razorpay.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(self \"https://checkout.razorpay.com\" \"https://api.razorpay.com\")" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async rewrites() {
    if (!supabaseUrl) return [];
    // Menu images are served from this domain so networks that block supabase.co still load them.
    return [
      {
        source: "/media/:path*",
        destination: `${supabaseUrl}/storage/v1/object/public/menu-images/:path*`,
      },
    ];
  },
};

export default nextConfig;

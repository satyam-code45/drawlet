import type { NextConfig } from "next";
import path from "path";
import { configDotenv } from "dotenv";

// Local dev reads NEXT_PUBLIC_SERVER_URL from the repo-root .env.
configDotenv({ path: path.resolve(process.cwd(), "../../.env"), override: false });

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;

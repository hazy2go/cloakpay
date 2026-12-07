import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  webpack: (config) => {
    // pino dynamically requires pino-pretty for dev pretty-printing; we never
    // call it but webpack tries to resolve at build time and fails on Vercel.
    // Marking it external leaves the dynamic require alone at runtime.
    config.externals = [...(config.externals || []), 'pino-pretty', 'encoding'];
    return config;
  },
};

export default nextConfig;

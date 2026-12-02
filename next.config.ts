import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || '.next',
  output: 'standalone',
  allowedDevOrigins: ['127.0.0.1'],
  serverExternalPackages: ['pg'],
  outputFileTracingIncludes: {
    '/api/**': ['./drizzle/**'],
  },
};

export default nextConfig;

import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  allowedDevOrigins: ['127.0.0.1'],
  serverExternalPackages: ['pg'],
  outputFileTracingIncludes: {
    '/api/**': ['./drizzle/**'],
  },
};

export default nextConfig;

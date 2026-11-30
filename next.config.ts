import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  serverExternalPackages: ['@libsql/client'],
  outputFileTracingIncludes: {
    '/api/**': ['./drizzle/**'],
  },
};

export default nextConfig;

import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  /* config options here */
  agentRules: false,
  experimental: { agentUpgrade: false },
  // Let phones on the same wifi use the dev server
  allowedDevOrigins: ['192.168.*.*', '10.*.*.*'],
  cacheComponents: true,
  devIndicators: false,
  partialPrefetching: true,
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
}

export default nextConfig

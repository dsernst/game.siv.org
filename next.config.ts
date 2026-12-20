import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  /* config options here */
  agentRules: false,
  experimental: { agentUpgrade: false },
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

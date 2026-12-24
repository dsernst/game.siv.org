import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'game.siv.org',
    short_name: 'SIV Game',
    start_url: '/',
    display: 'standalone',
    background_color: '#f7f7fa',
    theme_color: '#4f5fd6',
    // Rings sit inside Android's maskable safe zone (inner 80% circle)
    icons: [{ src: '/icon', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }],
  }
}

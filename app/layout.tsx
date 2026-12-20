import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'game.siv.org',
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className="antialiased">
      <body>{children}</body>
    </html>
  )
}

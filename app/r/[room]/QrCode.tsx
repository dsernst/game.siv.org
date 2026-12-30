'use client'

import { useState } from 'react'
import { renderSVG } from 'uqr'
import { focus, secondary } from '@/lib/styles'

// Button that opens a fullscreen QR code of the current page URL
export function QrCode({ room }: { room: string }) {
  const [svg, setSvg] = useState<string | null>(null)

  return (
    <>
      {/* "Show QR" button */}
      <button
        aria-label="Show QR code"
        // Dark-on-white card, even in dark mode: some scanners can't read inverted codes
        onClick={() => setSvg(renderSVG(location.href, { whiteColor: 'transparent' }))}
        className={`inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-xs font-medium backdrop-blur transition hover:bg-subtle active:scale-[.95] ${focus}`}
      >
        {/* QR icon */}
        <svg
          aria-hidden
          viewBox="0 0 16 16"
          className="size-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        >
          <rect x="2" y="2" width="4.5" height="4.5" rx="1" />
          <rect x="9.5" y="2" width="4.5" height="4.5" rx="1" />
          <rect x="2" y="9.5" width="4.5" height="4.5" rx="1" />
          <path d="M9.5 9.5h2v2M14 9.5v1M9.5 14h1M12.5 12.5H14V14h-1.5z" />
        </svg>
        QR
      </button>

      {/* Fullscreen QR modal */}
      {svg && (
        <dialog
          ref={(d) => {
            if (d && !d.open) d.showModal()
          }}
          onClose={() => setSvg(null)}
          onClick={(e) => e.currentTarget.close()}
          className="m-0 size-full max-h-none max-w-none cursor-pointer bg-bg p-8 text-fg"
        >
          <div className="flex size-full flex-col items-center justify-center gap-6">
            <div
              className="aspect-square w-full max-w-[min(100%,70dvh,calc(100dvh-14rem))] rounded-3xl bg-white/90 p-[6%] shadow-card [&>svg]:size-full"
              dangerouslySetInnerHTML={{ __html: svg }}
            />
            <p className="font-mono text-lg">
              Join room: <span className="font-bold">{room}</span>
            </p>
            <ShareLink />
            <p className="text-sm text-muted">Tap anywhere to close</p>
          </div>
        </dialog>
      )}
    </>
  )
}

/** Opens the native share sheet for the current URL, or copies it where that's unsupported */
function ShareLink() {
  const [copied, setCopied] = useState(false)
  const canShare = !!navigator.share

  return (
    <button
      onClick={(e) => {
        e.stopPropagation() // Keep the modal open

        // Dismissing the share sheet rejects, which is fine to ignore
        if (canShare) navigator.share({ url: location.href }).catch(() => {})
        else navigator.clipboard.writeText(location.href).then(() => setCopied(true))
      }}
      className={`${secondary} outline-none focus-visible:bg-subtle`}
    >
      {canShare ? 'Share link' : !copied ? 'Copy link' : 'Copied!'}
    </button>
  )
}

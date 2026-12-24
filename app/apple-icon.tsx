import { ImageResponse } from 'next/og'

export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

export default function Icon() {
  return icon(180)
}

// iOS & Android mask the corners themselves, so fill the whole square
export function icon(px: number) {
  const s = px / 180
  const ring = (d: number, border: number, alpha: number) => ({
    width: d * s,
    height: d * s,
    borderRadius: '50%',
    border: `${border * s}px solid rgba(255,255,255,${alpha})`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  })

  return new ImageResponse(
    <div
      style={{
        ...ring(180, 0, 0),
        borderRadius: 0,
        background: 'linear-gradient(135deg, #c2348f, #4f5fd6, #0e8f80)',
      }}
    >
      <div style={ring(130, 6, 0.35)}>
        <div style={ring(88, 8, 0.65)}>
          <div style={{ width: 32 * s, height: 32 * s, borderRadius: '50%', background: '#fff' }} />
        </div>
      </div>
    </div>,
    { width: px, height: px },
  )
}

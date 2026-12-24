import { ImageResponse } from 'next/og'

export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

const ring = (d: number, border: number, alpha: number) => ({
  width: d,
  height: d,
  borderRadius: '50%',
  border: `${border}px solid rgba(255,255,255,${alpha})`,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
})

// iOS rounds the corners itself, so fill the whole square
export default function Icon() {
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
          <div style={{ width: 32, height: 32, borderRadius: '50%', background: '#fff' }} />
        </div>
      </div>
    </div>,
    size
  )
}

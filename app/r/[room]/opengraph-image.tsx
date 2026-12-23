import { ImageResponse } from 'next/og'
import { connection } from 'next/server'
import { getRoom } from '@/lib/db'

export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

const ago = (ms: number) => {
  const m = Math.round((Date.now() - ms) / 60000)
  if (m < 1) return 'Just now'
  if (m < 60) return `${m}m ago`
  if (m < 1440) return `${Math.round(m / 60)}h ago`
  return `${Math.round(m / 1440)}d ago`
}

// ImageResponse needs raw TTFs; Google serves TTF when the user agent doesn't advertise woff2
const font = async (weight: 400 | 700) => {
  const css = await fetch(
    `https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@${weight}`,
  ).then((r) => r.text())
  const url = css.match(/src: url\((.+?)\) format\('truetype'\)/)?.[1]
  return { name: 'Jakarta', weight, data: await fetch(url!).then((r) => r.arrayBuffer()) }
}
// ponytail: fetched once per server instance, so a failed fetch sticks (default font) until a cold start
const fonts = Promise.all([font(400), font(700)]).catch(() => undefined)

/* NOTE
iMessage caches image-previews per URL, so a re-sent link can be stale.
Can bust by sharing the link with a query like ?q=<question count>. */

export default async function Image({ params }: { params: Promise<{ room: string }> }) {
  await connection()
  const { names, questions } = await getRoom((await params).room)
  const q = questions.at(-1)
  return card(q && { at: q.at, name: names[q.by] ?? 'someone', text: q.text })
}

// Without a question it's the generic card, also used for the homepage
export async function card(q?: { at: number; name: string; text: string }) {
  const len = q?.text.length ?? 0
  // [max chars, font size]: longer questions shrink to fit
  const maxCharsToFontSize = [
    [60, 96],
    [120, 80],
    [200, 64],
    [250, 52],
  ]
  const headline = maxCharsToFontSize.find(([max]) => len <= max)?.[1] ?? 46

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: 64,
        gap: 28,
        background: 'linear-gradient(135deg, #e7ecfb, #f7f7fa 55%, #fbeee6)',
        color: '#1c1f2e',
        fontFamily: 'Jakarta',
      }}
    >
      <div style={{ display: 'flex', fontSize: Math.min(64, headline), color: '#4a5063' }}>
        {q ? (
          <>
            {ago(q.at)},&nbsp;<b style={{ color: '#1c1f2e' }}>{q.name}</b>
            &nbsp;asked:
          </>
        ) : (
          'A game about reading the room'
        )}
      </div>
      <div
        style={{
          display: 'flex',
          fontSize: headline,
          fontWeight: 700,
          lineHeight: 1.2,
        }}
      >
        {q?.text ?? 'Think you know what this group really thinks?'}
      </div>
    </div>,
    { ...size, fonts: await fonts },
  )
}

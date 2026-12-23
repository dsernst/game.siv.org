import { ImageResponse } from 'next/og'
import { connection } from 'next/server'
import { getRoom } from '@/lib/db'
import { bold, fit, fonts, gap, lineHeight, pad, size } from '@/lib/og'

export { size }
export const contentType = 'image/png'

const ago = (ms: number) => {
  const m = Math.round((Date.now() - ms) / 60000)
  if (m < 1) return 'Just now'
  if (m < 60) return `${m}m ago`
  if (m < 1440) return `${Math.round(m / 60)}h ago`
  return `${Math.round(m / 1440)}d ago`
}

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
  const top = q ? `${ago(q.at)}, ${q.name} asked:` : 'A game about reading the room'
  const text = q?.text ?? 'Think you know what this group really thinks?'
  // Longer questions shrink to fit
  const px = fit(await bold, top, text)

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: pad,
        gap,
        background: 'linear-gradient(135deg, #e7ecfb, #f7f7fa 55%, #fbeee6)',
        color: '#1c1f2e',
        fontFamily: 'Jakarta',
      }}
    >
      <div
        style={{
          display: 'flex',
          fontSize: px.top,
          lineHeight,
          color: '#4a5063',
        }}
      >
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
          fontSize: px.headline,
          fontWeight: 700,
          lineHeight,
        }}
      >
        {text}
      </div>
    </div>,
    { ...size, fonts: await fonts },
  )
}

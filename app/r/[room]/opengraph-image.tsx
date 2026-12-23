import { ImageResponse } from 'next/og'
import { connection } from 'next/server'
import { getRoom } from '@/lib/db'
import { ago, bold, fit, fonts, gap, lineHeight, lines, pad, size, type Question } from '@/lib/og'

export { size }
export const contentType = 'image/png'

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
export async function card(q?: Question) {
  const { top, text } = lines(q)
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
          top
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

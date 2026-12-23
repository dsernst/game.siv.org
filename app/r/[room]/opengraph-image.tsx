import { ImageResponse } from 'next/og'
import { connection } from 'next/server'
import { parse, type Font } from 'opentype.js'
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
const bold = fonts.then((f) => f && parse(f[1].data))

const pad = 64
const gap = 28
const lineHeight = 1.2

// Greedy word wrap like the renderer's, measured with the bold font (slightly wider than regular, so conservative)
function lineCount(f: Font, text: string, px: number) {
  const max = size.width - 2 * pad - 8 // small margin for renderer rounding
  const space = f.getAdvanceWidth(' ', px)
  let lines = 1
  let x = 0
  for (const word of text.split(/\s+/)) {
    const w = f.getAdvanceWidth(word, px)
    if (x && x + space + w > max) [lines, x] = [lines + 1, w]
    else x += (x ? space : 0) + w
  }
  return lines
}

// Binary search for the largest px in [lo, hi] that passes ok (ok is monotonic: bigger text never fits better)
function largest(lo: number, hi: number, ok: (px: number) => boolean) {
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    if (ok(mid)) lo = mid
    else hi = mid - 1
  }
  return lo
}

/*
Font sizes for the top line (kept to one line, so long names shrink it rather than wrap)
and the headline (largest that fits the card's height with the top line).
*/
function fit(f: Font | undefined, top: string, text: string) {
  if (!f) return { top: 40, headline: 46 } // fallback font can't be measured; these fit even 300 chars
  const topMax = largest(20, 64, (px) => lineCount(f, top, px) === 1)
  const headline = largest(32, 96, (px) => {
    const t = Math.min(topMax, px)
    return t * lineHeight + gap + lineCount(f, text, px) * px * lineHeight <= size.height - 2 * pad
  })
  return { top: Math.min(topMax, headline), headline }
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

import { readFile } from 'fs/promises'
import { join } from 'path'
import { parse, type Font } from 'opentype.js'

/*
Layout math for the link preview card (app/r/[room]/opengraph-image.tsx).
Constraints, guarded by og.test.ts: text never overflows the card, the top line stays on
one line, and the headline is as large as fits (96px max).
*/

export const size = { width: 1200, height: 630 }
export const pad = 64
export const gap = 28
export const lineHeight = 1.2

// Bundled (not fetched from Google Fonts) so there's no external dependency. ImageResponse needs raw TTFs.
// Literal paths so Next's file tracing ships them with the deployment
export const fonts = Promise.all([
  readFile(join(process.cwd(), 'assets/PlusJakartaSans-Regular.ttf')),
  readFile(join(process.cwd(), 'assets/PlusJakartaSans-Bold.ttf')),
]).then(([regular, bold]) => [
  { name: 'Jakarta', weight: 400 as const, data: regular },
  { name: 'Jakarta', weight: 700 as const, data: bold },
])
export const bold = fonts.then((f) => parse(new Uint8Array(f[1].data).buffer))

// Greedy word wrap like the renderer's, measured with the bold font (slightly wider than regular, so conservative)
export function lineCount(f: Font, text: string, px: number) {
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
export function fit(f: Font, top: string, text: string) {
  const height = (t: number, px: number) =>
    t * lineHeight + gap + lineCount(f, text, px) * px * lineHeight
  const topMax = largest(20, 64, (px) => lineCount(f, top, px) === 1)
  const headline = largest(
    32,
    96,
    (px) => height(Math.min(topMax, px), px) <= size.height - 2 * pad,
  )
  const t = Math.min(topMax, headline)
  return { top: t, headline, height: height(t, headline) }
}

import { samples } from '@/lib/og'
import { card } from '../r/[room]/opengraph-image'

// Dev-only playground for the link preview card. In prod it'd let anyone mint images on our domain.
export async function GET(req: Request) {
  if (process.env.NODE_ENV === 'production') return new Response('Not found', { status: 404 })
  const p = new URL(req.url).searchParams
  const sample = p.get('sample')
  if (sample !== null) return card(samples[sample])
  if (p.has('img')) {
    const text = p.get('text')?.trim()
    return card(
      text
        ? { at: Date.now() - Number(p.get('ago')) * 60000, name: p.get('name') || 'someone', text }
        : undefined,
    )
  }
  return new Response(page, { headers: { 'content-type': 'text/html' } })
}

const page = `<!doctype html>
<title>Link preview playground</title>
<body style="font-family: system-ui; max-width: 760px; margin: 40px auto; display: grid; gap: 12px">
  <label>Name <input id="name" value="Alex"></label>
  <label>Minutes ago <input id="ago" type="number" value="4320"></label>
  <label>Question (<span id="n"></span>/300, empty = generic card)
    <textarea id="text" rows="4" maxlength="300" style="width: 100%">Is pineapple on pizza good?</textarea>
  </label>
  <img id="img" width="600" height="315" style="border-radius: 12px; box-shadow: 0 2px 12px #0003">
  <img id="small" width="300" height="158" style="border-radius: 8px; box-shadow: 0 2px 12px #0003">
  <script>
    const $ = (id) => document.getElementById(id)
    const render = () => {
      $('n').textContent = $('text').value.length
      $('img').src = $('small').src = '?img&' + new URLSearchParams({ name: $('name').value, ago: $('ago').value, text: $('text').value })
    }
    document.oninput = render
    render()
  </script>

  <h2 style="margin: 32px 0 0">Test samples (lib/og.ts)</h2>
  ${Object.keys(samples)
    .map(
      (key) => `<figure style="margin: 0">
    <figcaption style="color: #666; margin-bottom: 6px">${key}</figcaption>
    <img src="?sample=${key}" width="600" height="315" style="border-radius: 12px; box-shadow: 0 2px 12px #0003">
  </figure>`,
    )
    .join('\n  ')}
</body>`

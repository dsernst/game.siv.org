import { expect, test } from 'bun:test'
import { bold, fit, lineCount, pad, size } from './og'

const f = await bold
const budget = size.height - 2 * pad

// [top line, headline]: realistic and worst cases for the link preview card
const cases: Record<string, [string, string]> = {
  generic: ['A game about reading the room', 'Think you know what this group really thinks?'],
  short: ['3d ago, Sam asked:', 'Is pineapple on pizza good?'],
  // Overflowed the bottom of the card in Signal under the old char-count sizing
  wrapsOddly: [
    '22h ago, A asked:',
    'It’s better to have a home that offers everything you need to live and everything you want to enjoy life, rather than one you have to leave to find those things elsewhere.',
  ],
  // Questions are capped at 300 chars, names at 40 (app/api/rooms/[room]/route.ts)
  longest: [`22h ago, ${'W'.repeat(40)} asked:`, 'Wwwww '.repeat(50).slice(0, 300)],
}

for (const [name, [top, text]] of Object.entries(cases))
  test(`og fit: ${name} stays inside the card, top line on one line, readable`, () => {
    const px = fit(f, top, text)
    expect(px.height).toBeLessThanOrEqual(budget)
    expect(lineCount(f, top, px.top)).toBe(1)
    expect(px.top).toBeLessThanOrEqual(px.headline)
    expect(px.headline).toBeGreaterThanOrEqual(32)
  })

test('og fit: short text gets the full 96px, long text shrinks', () => {
  expect(fit(f, ...cases.short).headline).toBe(96)
  expect(fit(f, ...cases.wrapsOddly).headline).toBeLessThan(96)
})

import { expect, test } from 'bun:test'
import { bold, fit, lineCount, lines, pad, samples, size, type Question } from './og'

const f = await bold
const budget = size.height - 2 * pad
const fitOf = (q?: Question) => {
  const { top, text } = lines(q)
  return { ...fit(f, top, text), topText: top }
}

for (const [name, q] of Object.entries(samples))
  test(`og fit: ${name} stays inside the card, top line on one line, readable`, () => {
    const px = fitOf(q)
    expect(px.height).toBeLessThanOrEqual(budget)
    expect(lineCount(f, px.topText, px.top)).toBe(1)
    expect(px.top).toBeLessThanOrEqual(px.headline)
    expect(px.headline).toBeGreaterThanOrEqual(32)
  })

test('og fit: short text gets the full 96px, long text shrinks', () => {
  expect(fitOf(samples.short).headline).toBe(96)
  expect(fitOf(samples.wrapsOddly).headline).toBeLessThan(96)
})

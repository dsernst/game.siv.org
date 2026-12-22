import { expect, test } from 'bun:test'
import { askerPoints, consensus, guessPoints, scores, stance, stats } from './game'

test('stance and consensus wording', () => {
  expect(stance(stats([-8, 12, 32], {}))).toBe('The group slightly agrees with the statement')
  expect(stance(stats([-100, -100], {}))).toBe('Everyone strongly disagrees with the statement')
  expect(stance(stats([-100, 100], {}))).toBe('The average response is neutral')
  expect(consensus(0)).toBe('It’s unanimous.')
  expect(consensus(16)).toBe('Opinions were fairly similar.')
  expect(consensus(100)).toBe('Opinions were far apart.')
})

test('stats: everyone agrees but guessed the group disagrees -> max surprisal', () => {
  const s = stats([100, 100], { a: -100, b: -100 })
  expect(s).toEqual({ n: 2, mean: 100, spread: 0, guesses: { a: -100, b: -100 }, surprisal: 200 })
  expect(guessPoints(s, 'a')).toBe(0)
  expect(askerPoints(s)).toBe(100)
})

test('stats: opposite misses do not cancel out', () => {
  const s = stats([0, 0], { a: -60, b: 60 })
  expect(s.surprisal).toBe(60)
  expect(guessPoints(s, 'a')).toBe(70)
  expect(askerPoints(s)).toBe(30)
})

test('scores: asking and guessing tallied separately', () => {
  const q = (by: string, s: ReturnType<typeof stats> | null) => ({
    id: by,
    by,
    text: '',
    responded: [],
    stats: s,
  })
  const { asking, guessing } = scores([
    q('a', stats([50, 50], { a: 50, b: 10 })),
    q('a', stats([0, 0], { b: 0 })),
    q('b', null),
  ])
  expect(asking).toEqual({ a: { total: 10 + 0, count: 2 } })
  expect(guessing).toEqual({ a: { total: 100, count: 1 }, b: { total: 80 + 100, count: 2 } })
})

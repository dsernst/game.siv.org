import { expect, test } from 'bun:test'
import { askerPoints, consensus, guessPoints, scores, stance, stats } from './game'

test('stance and consensus wording', () => {
  expect(stance(stats([-4, 6, 16], {}))).toBe('The group slightly agrees with the statement')
  expect(stance(stats([-50, -50], {}))).toBe('Everyone strongly disagrees with the statement')
  expect(stance(stats([-50, 50], {}))).toBe('The average response is neutral')
  expect(consensus(0)).toBe('It’s unanimous.')
  expect(consensus(8)).toBe('Opinions were fairly similar.')
  expect(consensus(50)).toBe('Opinions were far apart.')
})

test('stats: everyone agrees but guessed the group disagrees -> max surprisal', () => {
  const s = stats([50, 50], { a: -50, b: -50 })
  expect(s).toEqual({ n: 2, mean: 50, spread: 0, guesses: { a: -50, b: -50 }, surprisal: 100 })
  expect(guessPoints(s, 'a')).toBe(0)
  expect(askerPoints(s)).toBe(100)
})

test('stats: opposite misses do not cancel out', () => {
  const s = stats([0, 0], { a: -30, b: 30 })
  expect(s.surprisal).toBe(30)
  expect(guessPoints(s, 'a')).toBe(70)
  expect(askerPoints(s)).toBe(30)
})

test('scores: asking and guessing tallied separately', () => {
  const q = (by: string, s: ReturnType<typeof stats> | null) => ({
    id: by,
    by,
    text: '',
    at: 0,
    responded: [],
    answering: 0,
    reveal: null,
    stats: s,
  })
  const { asking, guessing } = scores([
    q('a', stats([25, 25], { a: 25, b: 5 })),
    q('a', stats([0, 0], { b: 0 })),
    q('b', null),
  ])
  expect(asking).toEqual({ a: { total: 10 + 0, count: 2 } })
  expect(guessing).toEqual({ a: { total: 100, count: 1 }, b: { total: 80 + 100, count: 2 } })
})

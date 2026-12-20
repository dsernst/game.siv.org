import { expect, test } from 'bun:test'
import { stats } from './game'

test('stats: everyone agrees but guessed the group disagrees -> max surprisal', () => {
  const s = stats([
    { self: 100, guess: -100 },
    { self: 100, guess: -100 },
  ])
  expect(s).toEqual({ n: 2, mean: 100, spread: 0, guess: -100, surprisal: 200 })
})

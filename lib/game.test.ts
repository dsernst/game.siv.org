import { expect, test } from 'bun:test'
import { derive, stats, type GameEvent } from './game'

test('stats: everyone agrees but guessed the group disagrees -> max surprisal', () => {
  const s = stats([
    { self: 100, guess: -100 },
    { self: 100, guess: -100 },
  ])
  expect(s).toEqual({ n: 2, mean: 100, spread: 0, guess: -100, surprisal: 200 })
})

test('derive: latest answer wins, frozen after reveal, author scores surprisal', () => {
  const events: GameEvent[] = [
    { type: 'question', id: 'q', by: 'alice', at: 1, text: 'X?' },
    {
      type: 'answer',
      id: 'a1',
      by: 'bob',
      at: 2,
      qid: 'q',
      self: -50,
      guess: 0,
    },
    {
      type: 'answer',
      id: 'a2',
      by: 'bob',
      at: 3,
      qid: 'q',
      self: 50,
      guess: 0,
    },
    {
      type: 'answer',
      id: 'a3',
      by: 'carol',
      at: 4,
      qid: 'q',
      self: 50,
      guess: 0,
    },
    { type: 'reveal', id: 'r', by: 'alice', at: 5, qid: 'q' },
    {
      type: 'answer',
      id: 'a4',
      by: 'carol',
      at: 6,
      qid: 'q',
      self: -100,
      guess: 0,
    },
  ]
  const { questions, scores } = derive(events)
  expect(questions[0].stats?.mean).toBe(50)
  expect(scores.alice).toBe(50)
})

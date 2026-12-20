import { expect, test } from 'bun:test'
import { tmpdir } from 'os'

process.env.TURSO_DATABASE_URL = `file:${tmpdir()}/game-test-${Date.now()}.db`
const { postToRoom, getRoom } = await import('./db')

test('room flow: answers hidden until reveal, final, and unlinked from players', async () => {
  const r = 'test'
  await postToRoom(r, { type: 'join', player: 'alice', name: 'Alice' })
  await postToRoom(r, { type: 'join', player: 'bob', name: 'Bob' })
  await postToRoom(r, { type: 'question', player: 'alice', text: 'X?' })
  const qid = (await getRoom(r)).questions[0].id

  await postToRoom(r, { type: 'answer', player: 'bob', qid, self: 80, guess: -80 })
  await expect(
    postToRoom(r, { type: 'answer', player: 'bob', qid, self: 0, guess: 0 }),
  ).rejects.toThrow('Already answered')
  await expect(postToRoom(r, { type: 'reveal', player: 'alice', qid })).rejects.toThrow(
    'Need at least 2',
  )

  await postToRoom(r, { type: 'answer', player: 'alice', qid, self: 60, guess: -60 })
  const before = (await getRoom(r)).questions[0]
  expect(before.responded.sort()).toEqual(['alice', 'bob'])
  expect(before.stats).toBeNull()

  await postToRoom(r, { type: 'reveal', player: 'bob', qid })
  expect((await getRoom(r)).questions[0].stats).toMatchObject({
    n: 2,
    mean: 70,
    guesses: { alice: -60, bob: -80 },
    surprisal: 140,
  })
  await expect(
    postToRoom(r, { type: 'answer', player: 'carol', qid, self: 0, guess: 0 }),
  ).rejects.toThrow()
})

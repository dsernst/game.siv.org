import { createClient } from '@libsql/client'
import { expect, test } from 'bun:test'
import { tmpdir } from 'os'

process.env.TURSO_DATABASE_URL = `file:${tmpdir()}/game-test-${Date.now()}.db`

// A revealed question saved before the v1 migration, on the old -100..100 scale
const raw = createClient({ url: process.env.TURSO_DATABASE_URL })
await raw.batch([
  'CREATE TABLE questions (id TEXT PRIMARY KEY, room TEXT NOT NULL, author TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL, revealed INTEGER NOT NULL DEFAULT 0)',
  'CREATE TABLE responded (qid TEXT, player TEXT, guess INTEGER NOT NULL, at INTEGER, PRIMARY KEY (qid, player)) WITHOUT ROWID',
  'CREATE TABLE answers (qid TEXT, id TEXT, self INTEGER NOT NULL, PRIMARY KEY (qid, id)) WITHOUT ROWID',
  "INSERT INTO questions VALUES ('q0', 'old', 'alice', 'Old?', 0, 1)",
  "INSERT INTO responded (qid, player, guess) VALUES ('q0', 'alice', -75), ('q0', 'bob', 100)",
  "INSERT INTO answers VALUES ('q0', 'x', 100), ('q0', 'y', 41)",
])
const { postToRoom, getRoom } = await import('./db')

test('migrations: old values halved, then rounded to whole numbers, and marked done', async () => {
  expect((await getRoom('old')).questions[0].stats).toMatchObject({
    mean: 36,
    guesses: { alice: -38, bob: 50 },
  })
  expect((await raw.execute('SELECT id FROM migrations')).rows.map((r) => r.id)).toEqual([1, 2])
})

test('room flow: answers hidden until reveal, and unlinked from players', async () => {
  const r = 'test'
  await postToRoom(r, { type: 'join', player: 'alice', name: 'Alice', secret: 's' })
  await postToRoom(r, { type: 'join', player: 'bob', name: 'Bob', secret: 's' })
  await postToRoom(r, { type: 'question', player: 'alice', text: 'X?' })
  const qid = (await getRoom(r)).questions[0].id

  await postToRoom(r, { type: 'answer', player: 'bob', qid, self: 40, guess: -40, secret: 'bob' })
  await expect(
    postToRoom(r, { type: 'answer', player: 'bob', qid, self: 0, guess: 0, secret: 'bob2' }),
  ).rejects.toThrow('Already answered')
  await expect(postToRoom(r, { type: 'reveal', player: 'alice', qid })).rejects.toThrow(
    'Need at least 2',
  )

  await postToRoom(r, {
    type: 'answer',
    player: 'alice',
    qid,
    self: 30,
    guess: -30,
    secret: 'alice',
  })
  const before = (await getRoom(r)).questions[0]
  expect(before.responded.sort()).toEqual(['alice', 'bob'])
  expect(before.stats).toBeNull()
  expect(before.reveal).toBeNull()

  await postToRoom(r, { type: 'reveal', player: 'bob', qid })
  expect((await getRoom(r)).questions[0].reveal).toEqual({
    by: 'bob',
    at: expect.any(Number),
    early: false,
  })
  // Someone joining later doesn't make it an early reveal
  await Bun.sleep(2)
  await postToRoom(r, { type: 'join', player: 'dave', name: 'Dave', secret: 's' })
  expect((await getRoom(r)).questions[0].reveal?.early).toBe(false)
  expect((await getRoom(r)).questions[0].stats).toMatchObject({
    n: 2,
    mean: 35,
    guesses: { alice: -30, bob: -40 },
    surprisal: 70,
  })
  await expect(
    postToRoom(r, { type: 'answer', player: 'carol', qid, self: 0, guess: 0, secret: 'carol' }),
  ).rejects.toThrow()
})

test('retract-answer: secret takes back an answer before reveal, then they can answer again', async () => {
  const r = 'retract'
  await postToRoom(r, { type: 'join', player: 'alice', name: 'Alice', secret: 's' })
  await postToRoom(r, { type: 'join', player: 'bob', name: 'Bob', secret: 's' })
  await postToRoom(r, { type: 'question', player: 'alice', text: 'X?' })
  const qid = (await getRoom(r)).questions[0].id

  await postToRoom(r, { type: 'answer', player: 'bob', qid, self: 40, guess: -40, secret: 'bob' })
  await postToRoom(r, {
    type: 'answer',
    player: 'alice',
    qid,
    self: 10,
    guess: 0,
    secret: 'alice',
  })
  await expect(
    postToRoom(r, { type: 'retract-answer', player: 'bob', qid, secret: 'wrong' }),
  ).rejects.toThrow('take back')
  expect((await getRoom(r)).questions[0].responded.sort()).toEqual(['alice', 'bob'])

  await postToRoom(r, { type: 'retract-answer', player: 'bob', qid, secret: 'bob' })
  expect((await getRoom(r)).questions[0].responded).toEqual(['alice'])
  await expect(postToRoom(r, { type: 'reveal', player: 'alice', qid })).rejects.toThrow(
    'Need at least 2',
  )

  await postToRoom(r, { type: 'answer', player: 'bob', qid, self: -20, guess: 10, secret: 'bob2' })
  await postToRoom(r, { type: 'reveal', player: 'alice', qid })
  expect((await getRoom(r)).questions[0].stats).toMatchObject({
    n: 2,
    mean: -5,
    guesses: { alice: 0, bob: 10 },
  })
  await expect(
    postToRoom(r, { type: 'retract-answer', player: 'bob', qid, secret: 'bob2' }),
  ).rejects.toThrow('Already revealed')
})

test('retract-answer: old answers keyed by a random id stay locked', async () => {
  const r = 'legacy-answer'
  await postToRoom(r, { type: 'join', player: 'alice', name: 'Alice', secret: 's' })
  await postToRoom(r, { type: 'question', player: 'alice', text: 'X?' })
  const qid = (await getRoom(r)).questions[0].id
  await postToRoom(r, { type: 'answer', player: 'alice', qid, self: 0, guess: 0, secret: 'now' })
  await raw.execute({
    sql: 'UPDATE answers SET id = ? WHERE qid = ?',
    args: ['not-a-hash', qid],
  })
  await expect(
    postToRoom(r, { type: 'retract-answer', player: 'alice', qid, secret: 'now' }),
  ).rejects.toThrow('take back')
  expect((await getRoom(r)).questions[0].responded).toEqual(['alice'])
})

test('rejoin: same name (any case) reclaims the player and their history', async () => {
  const r = 'rejoin'
  await postToRoom(r, { type: 'join', player: 'alice', name: 'Alice', secret: 's' })
  await postToRoom(r, { type: 'join', player: 'bob', name: 'Bob', secret: 's' })
  await postToRoom(r, { type: 'question', player: 'alice', text: 'X?' })
  const qid = (await getRoom(r)).questions[0].id
  await postToRoom(r, { type: 'answer', player: 'alice', qid, self: 0, guess: 0, secret: 'a' })

  await postToRoom(r, { type: 'join', player: 'alice2', name: 'alice', secret: 's' })
  const room = await getRoom(r)
  expect(room.names).toEqual({ alice2: 'alice', bob: 'Bob' })
  expect(room.questions[0]).toMatchObject({ by: 'alice2', responded: ['alice2'] })
  await expect(
    postToRoom(r, { type: 'answer', player: 'alice2', qid, self: 0, guess: 0, secret: 'a2' }),
  ).rejects.toThrow('Already answered')

  await postToRoom(r, { type: 'answer', player: 'bob', qid, self: 0, guess: 0, secret: 'b' })
  await postToRoom(r, { type: 'join', player: 'carol', name: 'Carol', secret: 's' })
  await postToRoom(r, { type: 'reveal', player: 'bob', qid })
  await postToRoom(r, { type: 'join', player: 'bob2', name: 'Bob', secret: 's' })
  expect((await getRoom(r)).questions[0].reveal).toMatchObject({ by: 'bob2', early: true })
})

test('delete-question: only the asker, only before anyone answers', async () => {
  const r = 'del'
  await postToRoom(r, { type: 'join', player: 'alice', name: 'Alice', secret: 's' })
  await postToRoom(r, { type: 'join', player: 'bob', name: 'Bob', secret: 's' })
  await postToRoom(r, { type: 'question', player: 'alice', text: 'Typo' })
  await postToRoom(r, { type: 'question', player: 'alice', text: 'Real' })
  const [typo, real] = (await getRoom(r)).questions.map((q) => q.id)

  await expect(
    postToRoom(r, { type: 'delete-question', player: 'bob', qid: typo }),
  ).rejects.toThrow('Only the asker')
  await postToRoom(r, { type: 'delete-question', player: 'alice', qid: typo })
  expect((await getRoom(r)).questions.map((q) => q.text)).toEqual(['Real'])

  await postToRoom(r, { type: 'answer', player: 'bob', qid: real, self: 0, guess: 0, secret: 'b' })
  await expect(
    postToRoom(r, { type: 'delete-question', player: 'alice', qid: real }),
  ).rejects.toThrow('Already answered')
})

test('active: shows writing and answering until submit or 15s idle', async () => {
  const r = 'active'
  await postToRoom(r, { type: 'join', player: 'alice', name: 'Alice', secret: 's' })
  await postToRoom(r, { type: 'join', player: 'bob', name: 'Bob', secret: 's' })
  expect(postToRoom(r, { type: 'active', player: 'eve', qid: null })).rejects.toThrow()

  await postToRoom(r, { type: 'active', player: 'alice', qid: null })
  expect((await getRoom(r)).writing).toEqual(['alice'])
  await postToRoom(r, { type: 'question', player: 'alice', text: 'X?' })
  const { writing, questions } = await getRoom(r)
  expect(writing).toEqual([])
  const qid = questions[0].id

  await postToRoom(r, { type: 'active', player: 'bob', qid })
  expect((await getRoom(r)).questions[0]).toMatchObject({ answering: 1, responded: [] })
  await raw.execute({
    sql: 'UPDATE players SET active_at = active_at - 16000 WHERE room = ?',
    args: [r],
  })
  expect((await getRoom(r)).questions[0].answering).toBe(0)

  await postToRoom(r, { type: 'active', player: 'bob', qid })
  await postToRoom(r, { type: 'answer', player: 'bob', qid, self: 0, guess: 0, secret: 'b' })
  expect((await getRoom(r)).questions[0].answering).toBe(0)
  expect(postToRoom(r, { type: 'active', player: 'bob', qid })).rejects.toThrow()
})

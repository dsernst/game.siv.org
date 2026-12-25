import { createClient } from '@libsql/client'
import { expect, test } from 'bun:test'

// ??= since bun shares the cached db module (and its client) with other test files
process.env.TURSO_DATABASE_URL ??= `file:/tmp/accounts-test-${Date.now()}.db`
const { getRoom, linkDevice, postToRoom } = await import('./db')
const raw = createClient({ url: process.env.TURSO_DATABASE_URL })

test('accounts: first login, locking, and a second device', async () => {
  await postToRoom('r1', { type: 'join', player: 'laptop', name: 'Dave', secret: 'ls' })
  await postToRoom('r2', { type: 'join', player: 'phone', name: 'D', secret: 'ps' })
  await postToRoom('r2', { type: 'join', player: 'bo', name: 'Bo', secret: 'bs' })

  // First login keeps this device's guest id, so its rooms link as-is
  expect(await linkDevice('uid1', 'laptop', 'ls')).toEqual({
    player: 'laptop',
    rooms: [{ room: 'r1', name: 'Dave', others: [] }],
  })

  // Locked: acting as it needs the login, and guests can't reclaim its name
  const ask = { type: 'question', player: 'laptop', text: 'hi' } as const
  expect(postToRoom('r1', ask)).rejects.toThrow('Log in')
  expect(postToRoom('r1', ask, 'uid2')).rejects.toThrow('Log in')
  expect(
    postToRoom('r1', { type: 'join', player: 'x', name: 'dave', secret: 'xs' }),
  ).rejects.toThrow('belongs')
  await postToRoom('r1', ask, 'uid1')

  // Second device: its guest rooms move onto the account's id
  const { player, rooms } = await linkDevice('uid1', 'phone', 'ps')
  expect(player).toBe('laptop')
  expect(rooms).toEqual([
    { room: 'r1', name: 'Dave', others: [] },
    { room: 'r2', name: 'D', others: ['Bo'] },
  ])
})

test("guest secrets: can't claim someone else's public id, legacy ids stay claimable", async () => {
  await postToRoom('r3', { type: 'join', player: 'victim', name: 'V', secret: 'vs' })
  const stolen = await linkDevice('uid3', 'victim', 'wrong')
  expect(stolen.player).not.toBe('victim')
  expect(stolen.rooms).toEqual([])

  // Joined before secrets shipped, so no accounts row
  await raw.execute("INSERT INTO players (room, id, name) VALUES ('r4', 'legacy', 'L')")
  expect((await linkDevice('uid4', 'legacy', '')).rooms).toEqual([
    { room: 'r4', name: 'L', others: [] },
  ])
})

test('rename: logged, and can’t take another player’s name', async () => {
  await postToRoom('r6', { type: 'join', player: 'a', name: 'Al', secret: 'as' })
  await postToRoom('r6', { type: 'join', player: 'b', name: 'Bo', secret: 'bs' })
  await expect(
    postToRoom('r6', { type: 'join', player: 'a', name: 'bo', secret: 'as' }),
  ).rejects.toThrow('taken')
  await postToRoom('r6', { type: 'join', player: 'a', name: 'Alice', secret: 'as' })
  const { rows } = await raw.execute("SELECT player, old, new FROM renames WHERE room = 'r6'")
  expect(rows.map((r) => [r.player, r.old, r.new])).toEqual([['a', 'Al', 'Alice']])
  expect((await getRoom('r6')).names).toEqual({ a: 'Alice', b: 'Bo' })
})

test('joined_at: set on join, kept on rejoin and reclaim', async () => {
  const joinedAt = async () =>
    (await raw.execute("SELECT joined_at FROM players WHERE room = 'r5'")).rows[0].joined_at
  await postToRoom('r5', { type: 'join', player: 'a', name: 'Al', secret: 'as' })
  const first = await joinedAt()
  expect(first).toBeNumber()
  await Bun.sleep(2)
  await postToRoom('r5', { type: 'join', player: 'a', name: 'Al', secret: 'as' })
  await postToRoom('r5', { type: 'join', player: 'a2', name: 'al', secret: 'as2' })
  expect(await joinedAt()).toBe(first)
})
